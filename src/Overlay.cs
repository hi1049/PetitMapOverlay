using System;
using System.Windows;
using System.Windows.Media;
using System.Windows.Interop;
using System.Windows.Input;
using System.Runtime.InteropServices;

namespace PetitOverlay
{
    static class Native
    {
        public const int Through=0x20, NoActivate=0x08000000, Style=-20;
        [DllImport("user32.dll",EntryPoint="GetWindowLongW")] public static extern int GetStyle(IntPtr hwnd,int index);
        [DllImport("user32.dll",EntryPoint="SetWindowLongW")] public static extern int SetStyle(IntPtr hwnd,int index,int value);
        [DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr hwnd,int id,uint modifiers,uint key);
        [DllImport("user32.dll")] public static extern bool UnregisterHotKey(IntPtr hwnd,int id);
    }

    sealed class Overlay : Window
    {
        public readonly Sheet CanvasView=new Sheet();
        public Action OnLock,OnHide;
        public Point[] Quad;
        Point start;
        Point[] before;
        int drag=-2;
        Rect monitor=Rect.Empty;
        public Overlay()
        {
            Title="쁘띠 맵 오버레이";
            WindowStyle=WindowStyle.None; AllowsTransparency=true; Background=Brushes.Transparent;
            ShowInTaskbar=false; Topmost=true; ShowActivated=false; ResizeMode=ResizeMode.NoResize;
            WindowStartupLocation=WindowStartupLocation.Manual;
            Content=CanvasView;
            MouseLeftButtonDown+=Press;
            MouseLeftButtonUp+=delegate { EndDrag(); };
            LostMouseCapture+=delegate {drag=-2;};
            MouseMove+=MovePointer;
            MouseWheel+=delegate(object s,MouseWheelEventArgs e){
                if(!CanvasView.Editing || drag!=-2)return;
                bool fine=(Keyboard.Modifiers&ModifierKeys.Shift)!=0;
                if((Keyboard.Modifiers&ModifierKeys.Control)!=0)
                    RotateAt((fine?.25:5.0)*e.Delta/120.0,ToDips(e.GetPosition(this)));
                else Scale(Math.Pow(fine?1.01:1.08,e.Delta/120.0),ToDips(e.GetPosition(this)));
                e.Handled=true;
            };
            MouseRightButtonUp+=delegate{if(CanvasView.Editing) OnLock();};
            KeyDown+=delegate(object s,KeyEventArgs e){
                if(!CanvasView.Editing) return;
                if(e.Key==Key.Escape) {OnHide();return;}
                if(e.Key==Key.Enter) {OnLock();return;}
                if(e.Key==Key.R) {RotateAroundView(90);return;}
                int n=(Keyboard.Modifiers&ModifierKeys.Shift)!=0?10:1;
                int dx=e.Key==Key.Left?-n:e.Key==Key.Right?n:0;
                int dy=e.Key==Key.Up?-n:e.Key==Key.Down?n:0;
                if(dx!=0 || dy!=0) {Nudge(dx,dy);e.Handled=true;}
            };
            Closing+=delegate(object s,System.ComponentModel.CancelEventArgs e){
                if(!Exiting){e.Cancel=true;OnHide();}
            };
        }
        public bool Exiting;
        // The quad lives in desktop DIPs. Its four corners may be tens of
        // thousands of pixels apart; only the visible part needs a window.
        Rect WorkAreaAt(Point p)
        {
            var src=PresentationSource.FromVisual(this);
            if(src==null) {
                new WindowInteropHelper(this).EnsureHandle();
                src=PresentationSource.FromVisual(this);
            }
            if(src==null || src.CompositionTarget==null) return SystemParameters.WorkArea;
            var target=src.CompositionTarget;
            var pixel=target.TransformToDevice.Transform(p);
            var screen=System.Windows.Forms.Screen.FromPoint(
                new System.Drawing.Point((int)Math.Round(pixel.X),(int)Math.Round(pixel.Y))).WorkingArea;
            var m=target.TransformFromDevice;
            return new Rect(m.Transform(new Point(screen.Left,screen.Top)),m.Transform(new Point(screen.Right,screen.Bottom)));
        }
        static Point Middle(Rect r) { return new Point(r.Left+r.Width/2,r.Top+r.Height/2); }
        Point ViewCenter()
        {
            if(Quad==null)return Middle(monitor.IsEmpty?SystemParameters.WorkArea:monitor);
            if(!CanvasView.Cropped)return new Projection(Quad).At(.5,.5);
            return new Point(Left+Width*.5,Top+Height*.5);
        }
        public void SetGrid(double pitchX,double pitchY,double angleDegrees,double skewDegrees,
                            int cols,int rows,double focusX,double focusY)
        {
            Point anchor=ViewCenter();
            SetGridAt(pitchX,pitchY,angleDegrees,skewDegrees,cols,rows,focusX,focusY,anchor.X,anchor.Y);
        }
        public void SetGridAt(double pitchX,double pitchY,double angleDegrees,double skewDegrees,
                              int cols,int rows,double focusX,double focusY,double screenX,double screenY,
                              bool constrainToMonitor=false)
        {
            if(cols<1 || rows<1 || !(pitchX>0) || !(pitchY>0))
                throw new ArgumentOutOfRangeException("pitchX");
            double a=angleDegrees*Math.PI/180, b=(angleDegrees+90+skewDegrees)*Math.PI/180;
            Vector x=new Vector(Math.Cos(a)*pitchX,Math.Sin(a)*pitchX);
            Vector y=new Vector(Math.Cos(b)*pitchY,Math.Sin(b)*pitchY);
            Point anchor=new Point(screenX,screenY);
            Point tl=anchor-focusX*x-focusY*y;
            var next=new[]{tl,tl+cols*x,tl+cols*x+rows*y,tl+rows*y};
            SetGridQuad(next,cols,rows,anchor,constrainToMonitor);
        }
        internal void SetGridQuad(Point[] next,int cols,int rows,Point anchor,bool constrainToMonitor=false)
        {
            if(cols<1 || rows<1 || !Projection.Valid(next))throw new ArgumentOutOfRangeException("next");
            EndDrag();
            CanvasView.Handle=-1;
            monitor=WorkAreaAt(anchor);
            CanvasView.GridColumns=cols;
            CanvasView.GridRows=rows;
            Apply(next,true,constrainToMonitor);
        }
        public void ShiftGrid(double dxCells,double dyCells,int cols,int rows)
        {
            if(Quad==null || cols<1 || rows<1)return;
            Vector x=((Quad[1]-Quad[0])+(Quad[2]-Quad[3]))/(2.0*cols);
            Vector y=((Quad[3]-Quad[0])+(Quad[2]-Quad[1]))/(2.0*rows);
            var next=(Point[])Quad.Clone();
            Vector shift=dxCells*x+dyCells*y;
            for(int i=0;i<4;i++)next[i]+=shift;
            if(!monitor.IsEmpty && !Projection.Intersects(next,monitor))return;
            CanvasView.Handle=-1;
            Apply(next,false);
        }
        public void Reset(Rect screen)
        {
            var r=CanvasView.Plan.Area;
            monitor=WorkAreaAt(Middle(screen));
            CanvasView.Handle=-1;
            double scale=Math.Min(Math.Min(660,screen.Width*.52)/r.Width,Math.Min(530,screen.Height*.63)/r.Height);
            double w=Math.Max(48,r.Width*scale),h=Math.Max(48,r.Height*scale);
            double l=screen.Left+(screen.Width-w)*.44,t=screen.Top+(screen.Height-h)*.5;
            Apply(new[]{new Point(l,t),new Point(l+w,t),new Point(l+w,t+h),new Point(l,t+h)},true);
        }
        public void SetEditing(bool editing)
        {
            EndDrag();
            var hwnd=new WindowInteropHelper(this).EnsureHandle();
            int style=Native.GetStyle(hwnd,Native.Style);
            const int flags=Native.Through|Native.NoActivate;
            Native.SetStyle(hwnd,Native.Style,editing?style&~flags:style|flags);
            CanvasView.Editing=editing;
            Cursor=editing?Cursors.SizeAll:null;
            CanvasView.Handle=-1;
            CanvasView.Redraw(false);
        }
        void EndDrag()
        {
            drag=-2;
            if(IsMouseCaptured) ReleaseMouseCapture();
        }
        void Apply(Point[] next,bool redraw,bool constrainToMonitor=false)
        {
            if(!Projection.Valid(next)) return;
            var rect=new Rect(next[0],next[1]); rect.Union(next[2]); rect.Union(next[3]);
            if(monitor.IsEmpty)monitor=WorkAreaAt(Middle(rect));
            // A moving crop must not carry the window onto another display.
            // Reject the unpadded quad before adding the drag handles. The
            // last visible window then stays on the original monitor, hidden
            // until the camera returns. A manual drag can still cross screens.
            bool limit=constrainToMonitor || rect.Width+30>monitor.Width || rect.Height+30>monitor.Height;
            if(limit && (!rect.IntersectsWith(monitor) || !Projection.Intersects(next,monitor)))return;
            rect.Inflate(15,15);
            bool cropped=limit && !monitor.Contains(rect);
            if(cropped)
            {
                rect.Intersect(monitor);
                if(rect.Width<16 || rect.Height<16)return;
            }
            if(CanvasView.Cropped || cropped)redraw=true;
            CanvasView.Cropped=cropped;
            Quad=next;
            Left=rect.Left; Top=rect.Top;
            double w=Math.Ceiling(rect.Width),h=Math.Ceiling(rect.Height);
            if(Width!=w || Height!=h) {Width=w;Height=h;redraw=true;}
            var pts=new Point[4];
            for(int i=0;i<4;i++) pts[i]=new Point(next[i].X-rect.X,next[i].Y-rect.Y);
            CanvasView.Points=pts;
            CanvasView.Redraw(redraw);
        }
        Point ToDips(Point p)
        {
            var src=PresentationSource.FromVisual(this);
            if(src==null) return new Point(p.X+Left,p.Y+Top);
            return src.CompositionTarget.TransformFromDevice.Transform(PointToScreen(p));
        }
        int Near(Point p)
        {
            for(int i=0;i<4;i++) if((p-Quad[i]).Length<=14) return i;
            return -1;
        }
        void Press(object sender,MouseButtonEventArgs e)
        {
            if(!CanvasView.Editing) return;
            Activate(); Focus();
            start=ToDips(e.GetPosition(this)); before=(Point[])Quad.Clone();
            drag=Near(start); CanvasView.Handle=drag; CaptureMouse();
            CanvasView.Redraw(false); e.Handled=true;
        }
        void MovePointer(object sender,MouseEventArgs e)
        {
            if(!CanvasView.Editing || Quad==null) return;
            Point p=ToDips(e.GetPosition(this));
            if(drag==-2)
            {
                var h=Near(p);
                Cursor=h<0?Cursors.SizeAll:h%2==0?Cursors.SizeNWSE:Cursors.SizeNESW;
                return;
            }
            if(e.LeftButton!=MouseButtonState.Pressed){EndDrag();return;}
            if(drag<0 && !monitor.Contains(p))monitor=WorkAreaAt(p);
            var pts=(Point[])before.Clone();
            for(int i=0;i<4;i++) if(drag<0 || i==drag) pts[i]+=p-start;
            Apply(pts,drag>=0);
        }
        public void Nudge(int dx,int dy)
        {
            if(Quad==null) return;
            var pts=(Point[])Quad.Clone();
            for(int i=0;i<4;i++) if(CanvasView.Handle<0 || i==CanvasView.Handle) pts[i]+=new Vector(dx,dy);
            Apply(pts,CanvasView.Handle>=0);
        }
        public void Scale(double ratio,Point anchor)
        {
            if(Quad==null) return;
            var pts=(Point[])Quad.Clone();
            for(int i=0;i<4;i++) pts[i]=anchor+ratio*(pts[i]-anchor);
            // Keep handles individually selectable on a very small image.
            if(ratio<1 && ((pts[1]-pts[0]).Length<18 || (pts[3]-pts[0]).Length<18))return;
            Apply(pts,true);
        }
        public void Rotate(double degrees)
        {
            if(Quad==null)return;
            RotateAt(degrees,new Projection(Quad).At(.5,.5));
        }
        public void RotateAroundView(double degrees)
        {
            if(Quad!=null)RotateAt(degrees,ViewCenter());
        }
        void RotateAt(double degrees,Point center)
        {
            var turn=Matrix.Identity;
            turn.RotateAt(degrees,center.X,center.Y);
            var pts=(Point[])Quad.Clone();
            turn.Transform(pts);
            Apply(pts,true);
        }
    }
}
