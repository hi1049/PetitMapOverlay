using System;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;

namespace PetitOverlay
{
    sealed partial class WebHost
    {
        bool gridKey=false;
        double[] calibration;
        Rect? target;
        string alignError;
        Matrix? adjustment;
        Point[] presented;
        int presentedColumns,presentedRows;
        bool deferred;

        void ForgetAdjustment()
        {
            adjustment=null;
            presented=null;
            deferred=false;
            glass.CanvasView.Visibility=Visibility.Visible;
        }
        void ClearCalibration()
        {
            target=null;calibration=null;alignError=null;
            ForgetAdjustment();
        }
        [StructLayout(LayoutKind.Sequential)]
        struct Edges { public int Left,Top,Right,Bottom; }
        [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Edges rect);
        [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window, out Edges rect);
        [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr window, ref Pixel point);
        [StructLayout(LayoutKind.Sequential)] struct Pixel {public int X,Y;}
        [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr window,int attribute,out Edges rect,int size);

        // The browser supplies tile and label metadata separately from the PNG.
        // The desktop draws them as vectors at the actual display scale.
        void SetLabels(byte[] body)
        {
            if(glass.CanvasView.Plan==null || body.Length<5) throw new InvalidDataException("지도 정보가 없습니다.");
            int w=body[0]*256+body[1],h=body[2]*256+body[3];
            if(w<1 || h<1 || w>256 || h>256 || (body.Length!=5 && body.Length!=5+w*h))
                throw new InvalidDataException("격자 크기가 잘못되었습니다.");
            byte[] labels=null;
            if(body.Length>5){
                labels=new byte[w*h];Buffer.BlockCopy(body,5,labels,0,w*h);
                foreach(byte n in labels)if(n>10 && n!=255)throw new InvalidDataException("층 번호가 잘못되었습니다.");
            }
            var sheet=glass.CanvasView;
            if(presented!=null && (w!=presentedColumns || h!=presentedRows)) ForgetAdjustment();
            sheet.GridLabels=labels;
            sheet.GridColumns=w;sheet.GridRows=h;sheet.GridOverlay=(body[4]&1)!=0;
            sheet.ObjectGrid=(body[4]&2)!=0;
            if(locked && glass.IsVisible) ResumeFollowing();
            sheet.Redraw(false);
        }
        double Density()
        {
            var source=PresentationSource.FromVisual(glass);
            if(source==null || source.CompositionTarget==null){
                var helper=new WindowInteropHelper(glass);helper.EnsureHandle();
                source=PresentationSource.FromVisual(glass);
            }
            return source==null || source.CompositionTarget==null?1:source.CompositionTarget.TransformToDevice.M11;
        }
        object Metrics()
        {
            var p=glass.Quad;
            int w=glass.CanvasView.GridColumns,h=glass.CanvasView.GridRows;
            if(p==null || w<1 || h<1)return null;
            double scale=Density();
            var u=(p[1]-p[0])/w;var v=(p[3]-p[0])/h;
            // A trapezoid's top and left lengths do not describe its local
            // pitch. Report the tangent of the visible calibration instead.
            if(calibration!=null && calibration[10]>0){
                var basis=Tangent(p,w,h,calibration[4],calibration[5]);
                u=new Vector(basis.M11,basis.M12);v=new Vector(basis.M21,basis.M22);
            }
            return new {
#if TEST_HOST
                originX=Math.Round(p[0].X*scale,3),originY=Math.Round(p[0].Y*scale,3),
                cropped=glass.CanvasView.Cropped,editingHint=glass.CanvasView.EditingHint,
#endif
                cols=w,rows=h,objectGrid=glass.CanvasView.ObjectGrid,px=Math.Round(u.Length*scale,3),py=Math.Round(v.Length*scale,3),
                angle=Math.Round(Math.Atan2(u.Y,u.X)*180/Math.PI,3),dpi=scale };
        }
        static double Value(string value,double min,double max)
        {
            double d;
            if(!double.TryParse(value,NumberStyles.Float,CultureInfo.InvariantCulture,out d) || double.IsNaN(d) || d<min || d>max)
                throw new InvalidDataException("격자 수치를 다시 확인하세요.");
            return d;
        }
        bool GridCommand(string command)
        {
            string[] words=command.Split(' ');
            if(words[0]=="ungrid"){ClearCalibration();return true;}
            if(words[0]=="rotate" && words.Length==2){
                double turn=Value(words[1],-360,360);
                glass.RotateAroundView(turn);
                if(calibration!=null)calibration[2]=(calibration[2]+turn)%360;
                return true;
            }
            var sheet=glass.CanvasView;
            int cols=sheet.GridColumns,rows=sheet.GridRows;
            if(cols<1 || rows<1)return false;
            if(words[0]=="shift" && words.Length==3){
                glass.ShiftGrid(Value(words[1],-256,256),Value(words[2],-256,256),cols,rows);
                return true;
            }
            bool follow=words[0]=="follow";
            if((!follow && words[0]!="grid") || (words.Length!=11 && words.Length!=12))return false;
            var c=new double[]{
                Value(words[1],2,1024),Value(words[2],2,1024),Value(words[3],-360,360),Value(words[4],-65,65),
                Value(words[5],-1024,1024),Value(words[6],-1024,1024),
                Value(words[7],0,32768),Value(words[8],0,32768),Value(words[9],0,32768),Value(words[10],0,32768),
                words.Length==12?Value(words[11],0,.03):0
            };
            if(c[6]>c[8] || c[7]>c[9] || (c[8]==0)!=(c[9]==0))throw new InvalidDataException("기준점이 화면 밖에 있습니다.");
            if(c[8]>0 && (c[8]<1 || c[9]<1))throw new InvalidDataException("기준 이미지의 픽셀 크기를 확인하세요.");
            CheckPerspective(c,rows);
            // A manual grid command is an absolute fit. A tracked frame is
            // relative to the most recent manual correction, including when
            // the browser's video resolution changes during the same stream.
            Rect? destination=target;
            if(c[8]==0 || calibration==null || (!follow && (c[8]!=calibration[8] || c[9]!=calibration[9])))
                destination=null;
            if(follow && presented!=null && (!locked || !glass.IsVisible)){
                // Never interrupt pointer capture or enqueue a backlog of old
                // positions. Only the latest measurement matters on resume.
                calibration=c;
                target=destination;
                deferred=true;
                return true;
            }
            if(follow && !deferred && presented!=null && presented==glass.Quad && calibration!=null){
                bool same=true;
                for(int i=0;i<c.Length;i++) if(c[i]!=calibration[i]){same=false;break;}
                if(same)return true;
            }
            ApplyGrid(c,destination,follow);
            target=destination;
            calibration=c;
            if(!follow)alignError=null;
            return true;
        }
        // Transform both measured basis vectors. A window can scale non-uniformly
        // when resized: its angles and pitches then change together.
        static Vector ScaledAxis(double pitch,double degrees,double sx,double sy)
        {
            double rad=degrees*Math.PI/180;
            return new Vector(sx*pitch*Math.Cos(rad),sy*pitch*Math.Sin(rad));
        }
        Matrix MeasuredGrid(double[] c,Rect? destination,out Point screenCenter)
        {
            double scale=Density(),sx=1,sy=1;
            Point anchor;
            if(c[8]>0 && destination.HasValue){
                Rect area=destination.Value;
                sx=area.Width/c[8]; sy=area.Height/c[9];
                screenCenter=new Point((area.X+area.Width/2)/scale,(area.Y+area.Height/2)/scale);
                anchor=new Point((area.X+sx*c[6])/scale,(area.Y+sy*c[7])/scale);
            } else {
                // An uncropped monitor-sized reference includes the taskbar.
                Rect frame=WorkArea();
                if(c[8]>0){
                    Rect screen=WorkArea(true);
                    if(Math.Abs(screen.Width*scale-c[8])<=2 && Math.Abs(screen.Height*scale-c[9])<=2)
                        frame=screen;
                }
                screenCenter=new Point(frame.Left+frame.Width/2,frame.Top+frame.Height/2);
                anchor=screenCenter+new Vector((c[6]-c[8]/2)/scale,(c[7]-c[9]/2)/scale);
            }
            Vector u=ScaledAxis(c[0],c[2],sx,sy)/scale;
            Vector v=ScaledAxis(c[1],c[2]+90+c[3],sx,sy)/scale;
            Point origin=anchor-c[4]*u-c[5]*v;
            return new Matrix(u.X,u.Y,v.X,v.Y,origin.X,origin.Y);
        }

        static void CheckPerspective(double[] c,int rows)
        {
            // The browser limits this to .75 before rounding for transport.
            // Never allow a pole or extreme magnification inside the map.
            if(c[10]*(rows-c[5])>.76)throw new InvalidDataException("원근 보정 범위를 벗어났습니다. 격자를 다시 맞춰 주세요.");
        }
        static Matrix Tangent(Point[] q,int cols,int rows,double fx,double fy)
        {
            fx=Math.Max(0,Math.Min(cols,fx));fy=Math.Max(0,Math.Min(rows,fy));
            var surface=new Projection(q);
            Point at=surface.At(fx/cols,fy/rows);
            // Symmetric sampling avoids biasing the north-south pitch when
            // consecutive rows have different projected heights.
            const double d=.01;
            var u=(surface.At((fx+d)/cols,fy/rows)-surface.At((fx-d)/cols,fy/rows))/(2*d);
            var v=(surface.At(fx/cols,(fy+d)/rows)-surface.At(fx/cols,(fy-d)/rows))/(2*d);
            Point origin=at-fx*u-fy*v;
            return new Matrix(u.X,u.Y,v.X,v.Y,origin.X,origin.Y);
        }
        // A drag, wheel zoom, or rotation replaces Overlay.Quad. At lock
        // time convert its shape back to grid coordinates once, never by
        // accumulating pixel deltas from frame to frame. WPF uses row vectors.
        void RememberAdjustment()
        {
            if(calibration==null || presented==null || glass.Quad==null || glass.Quad==presented)return;
            Point anchor;
            var inverse=MeasuredGrid(calibration,target,out anchor);
            if(!inverse.HasInverse)return;
            inverse.Invert();
            var q=glass.Quad;
            // The four independent perspective handles have no exact affine
            // equivalent. Preserve the local tangent at the focus for those.
            var hand=Tangent(q,presentedColumns,presentedRows,calibration[4],calibration[5]);
            if(!hand.HasInverse || hand.Determinant<=0)return;
            adjustment=hand*inverse;
            presented=q;
            deferred=false;
        }

        void ResumeFollowing()
        {
            if(!deferred || calibration==null || glass.CanvasView.GridColumns==0)return;
            try{ApplyGrid(calibration,target,true);}
            catch(InvalidDataException e){alignError=e.Message;}
            catch(ArgumentException){alignError="도면 크기가 범위를 벗어났습니다. 다시 맞춰 주세요.";}
            catch(InvalidOperationException){alignError="도면 위치를 초기화한 뒤 다시 맞춰 주세요.";}
        }

        void ApplyGrid(double[] c,Rect? destination,bool follow=false)
        {
            var sheet=glass.CanvasView;
            if(c==null || sheet.GridColumns<1 || sheet.GridRows<1)return;
            Point anchor;
            Matrix grid=MeasuredGrid(c,destination,out anchor);
            if(follow && adjustment.HasValue)grid=adjustment.Value*grid;
            var u=new Vector(grid.M11,grid.M12);
            var v=new Vector(grid.M21,grid.M22);
            if(!grid.HasInverse || grid.Determinant<=0)
                throw new InvalidDataException("도면의 가로와 세로 방향을 다시 맞춰 주세요.");
            // Anchor the monitor to the window centre even when a measured
            // crossing or the map's top-left corner is many screens away.
            bool constrain=follow || c[8]>0;
            var previous=glass.Quad;
            int cols=sheet.GridColumns,rows=sheet.GridRows;
            if(c[10]>0){
                // Re-check after a deferred update in case the crop changed.
                CheckPerspective(c,rows);
                Point center=grid.Transform(new Point(c[4],c[5]));
                var next=new Point[4];
                for(int i=0;i<4;i++){
                    double x=(i==1||i==2?cols:0)-c[4],y=(i<2?0:rows)-c[5];
                    next[i]=center+(x*u+y*v)/(1-c[10]*y);
                }
                glass.SetGridQuad(next,cols,rows,anchor,constrain);
            } else {
                grid.Invert();
                Point focus=grid.Transform(anchor);
                glass.SetGridAt(u.Length,v.Length,Math.Atan2(u.Y,u.X)*180/Math.PI,
                    Vector.AngleBetween(u,v)-90,cols,rows,focus.X,focus.Y,anchor.X,anchor.Y,constrain);
            }
            if(glass.Quad==previous && !follow)
                throw new InvalidDataException("도면이 화면을 벗어났습니다. 지도 기준점을 화면 안으로 옮겨 주세요.");
            // A cropped map can move completely off screen. Keep the window
            // locked, but never leave a stale guide at its previous position.
            sheet.Visibility=glass.Quad==previous ? Visibility.Hidden : Visibility.Visible;
            if(!follow)adjustment=null;
            presented=glass.Quad;
            presentedColumns=sheet.GridColumns;
            presentedRows=sheet.GridRows;
            deferred=false;
        }

        // Only on the user's Ctrl+Alt+G. Read the current window's rectangle;
        // no process access, window enumeration, screen capture or input injection.
        void AlignForeground()
        {
            // Keep following the last valid window if the selected one cannot
            // be measured. Commit new bounds only after a successful fit.
            alignError=null;
            if(calibration==null || calibration[8]<=0 || glass.CanvasView.GridColumns==0){
                alignError="먼저 게임 창 미리보기나 배경 이미지에서 격자를 맞춘 뒤 도면을 띄우세요.";
                return;
            }
            var active=GetForegroundWindow();
            if(active==IntPtr.Zero || active==new WindowInteropHelper(glass).Handle){
                alignError="도면을 우클릭해 고정하고 게임 창을 선택한 뒤 Ctrl+Alt+G를 다시 누르세요.";
                return;
            }
            Edges r;
            if((DwmGetWindowAttribute(active,9,out r,Marshal.SizeOf(typeof(Edges)))!=0 && !GetWindowRect(active,out r)) ||
                r.Right<=r.Left || r.Bottom<=r.Top){
                alignError="창 크기를 읽을 수 없습니다. 게임을 창 모드로 열고 다시 시도하세요.";
                return;
            }
            var bounds=new Rect(r.Left,r.Top,r.Right-r.Left,r.Bottom-r.Top);
            Edges client;var start=new Pixel();
            double aspect=calibration[8]/calibration[9];
            if(GetClientRect(active,out client) && ClientToScreen(active,ref start) && client.Bottom>0 && client.Right>0 &&
                Math.Abs((double)client.Right/client.Bottom-aspect)<Math.Abs(bounds.Width/bounds.Height-aspect))
                bounds=new Rect(start.X,start.Y,client.Right,client.Bottom);
            if(bounds.Width<100 || bounds.Height<100 || Math.Abs(bounds.Width/bounds.Height/aspect-1)>.12){
                alignError="선택한 창과 기준 이미지의 비율이 다릅니다. 현재 게임 창에서 격자를 다시 맞추세요.";
                return;
            }
            try{
                ApplyGrid(calibration,bounds);
                SetLocked(true);
                target=bounds;
            }
            catch(InvalidDataException e){alignError=e.Message;}
            catch(ArgumentException){alignError="게임 창의 격자가 너무 작거나 기울어졌습니다. 확대 후 다시 맞추세요.";}
            catch(InvalidOperationException){alignError="도면을 표시하지 못했습니다. 도면 위치를 초기화해 주세요.";}
        }
    }
}
