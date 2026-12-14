using System;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;

namespace PetitOverlay
{
    sealed class MapPane:FrameworkElement
    {
        public Plan Doc;
        public Action Changed;
        public Action<string> Hover;
        public int SnapSize=16;
        public double Zoom=1;
        public Vector Shift;
        Point startPt,startCell;
        bool choosing;
        Int32Rect selection;
        static readonly Brush Slate=new SolidColorBrush(Color.FromRgb(30,53,67));
        public MapPane()
        {
            ClipToBounds=true;
            Cursor=Cursors.Cross; Focusable=true;
            MouseWheel+=ZoomBy;
            MouseLeftButtonDown+=Begin;
            MouseMove+=Track;
            MouseLeftButtonUp+=End;
            LostMouseCapture+=delegate{choosing=false;InvalidateVisual();};
            MouseLeave+=delegate{Hover("");};
            MouseRightButtonDown+=delegate{ResetZoom();};
            KeyDown+=Nudge;
        }
        public void ResetZoom(){Zoom=1;Shift=new Vector();InvalidateVisual();}
        Rect Extent()
        {
            double k=Math.Min((ActualWidth-10)/Doc.Width,(ActualHeight-10)/Doc.Height)*Zoom;
            double w=k*Doc.Width,h=k*Doc.Height;
            return new Rect((ActualWidth-w)*.5+Shift.X,(ActualHeight-h)*.5+Shift.Y,w,h);
        }
        void ZoomBy(object s,MouseWheelEventArgs e)
        {
            double z=Math.Min(24,Math.Max(1,Zoom*Math.Pow(1.35,e.Delta/120.0)));
            Vector v=e.GetPosition(this)-new Point(ActualWidth/2,ActualHeight/2);
            Shift=v-(v-Shift)*(z/Zoom);
            Zoom=z; if(z<=1)Shift=new Vector();
            Rect area=Extent();
            Shift.X=Math.Min(Shift.X+ActualWidth*.5-area.Left,Math.Max(Shift.X,Shift.X+ActualWidth*.5-area.Right));
            Shift.Y=Math.Min(Shift.Y+ActualHeight*.5-area.Top,Math.Max(Shift.Y,Shift.Y+ActualHeight*.5-area.Bottom));
            InvalidateVisual();e.Handled=true;
        }
        Point Cell(Point mouse)
        {
            Rect b=Extent();
            return new Point(Math.Max(0,Math.Min(Doc.Width-1,Math.Floor((mouse.X-b.X)/b.Width*Doc.Width))),
                             Math.Max(0,Math.Min(Doc.Height-1,Math.Floor((mouse.Y-b.Y)/b.Height*Doc.Height))));
        }
        void Begin(object s,MouseButtonEventArgs e)
        {
            startPt=e.GetPosition(this);
            if(!Extent().Contains(startPt))return;
            Focus();startCell=Cell(startPt);selection=Doc.Area;choosing=true;CaptureMouse();
            Track(s,e);
        }
        void Track(object s,MouseEventArgs e)
        {
            var p=e.GetPosition(this);
            var c=Cell(p);
            int x=(int)c.X,y=(int)c.Y;
            if(choosing)
            {
                if((p-startPt).Length>3) selection=Doc.Box((int)startCell.X,(int)startCell.Y,x,y);
                else if(!Doc.IsImage) selection=Doc.Snap(x,y,SnapSize);
                Hover(selection.Width+" × "+selection.Height+(Doc.IsImage?" px":"칸"));
                InvalidateVisual();
            }
            else if(!Extent().Contains(p)) Hover("");
            else if(Doc.IsImage) Hover(x+", "+y);
            else
            {
                int i=y*Doc.Width+x;
                string info=Doc.IsFixed(i)?"광장":Doc.Map.Water[i]?Doc.Altitude(i)+"층 물":Doc.Altitude(i)>1?Doc.Altitude(i)+"층":"";
                Hover(Doc.District(x,y)+"   "+x+", "+y+"   "+info);
            }
        }
        void End(object s,MouseButtonEventArgs e)
        {
            if(!choosing)return;
            Track(s,e); choosing=false; ReleaseMouseCapture();
            if(selection.Width>0 && selection.Height>0){Doc.Area=selection;Changed();}
            Hover(""); InvalidateVisual();
        }
        void Nudge(object sender,KeyEventArgs e)
        {
            var r=Doc.Area;
            int dx=e.Key==Key.Left?-1:e.Key==Key.Right?1:0,dy=e.Key==Key.Up?-1:e.Key==Key.Down?1:0;
            if(dx==0 && dy==0)return;
            if(Keyboard.Modifiers==ModifierKeys.Shift) {dx*=r.Width;dy*=r.Height;}
            r.X=Math.Min(Doc.Width-r.Width,Math.Max(0,r.X+dx));
            r.Y=Math.Min(Doc.Height-r.Height,Math.Max(0,r.Y+dy));
            Doc.Area=r; Changed();InvalidateVisual();e.Handled=true;
        }
        protected override void OnRender(DrawingContext dc)
        {
            if(Doc==null || ActualWidth<12 || ActualHeight<12) return;
            var box=new Rect(0,0,ActualWidth,ActualHeight);
            dc.DrawRoundedRectangle(Slate,null,box,10,10);
            dc.PushClip(new RectangleGeometry(box,10,10));
            var b=Extent();
            double k=b.Width/Doc.Width;
            dc.DrawImage(Doc.Preview,b);
            if(!Doc.IsImage)
            {
                var map=Doc.Map;
                var line=new Pen(new SolidColorBrush(Color.FromArgb(100,240,255,255)),1);
                var grid=new Pen(new SolidColorBrush(Color.FromArgb(55,240,255,255)),.65);
                dc.PushClip(new RectangleGeometry(b));
                if(k>7)
                {
                    for(int i=0;i<=Doc.Width;i++) dc.DrawLine(grid,new Point(b.X+i*k,b.Y),new Point(b.X+i*k,b.Bottom));
                    for(int i=0;i<=Doc.Height;i++) dc.DrawLine(grid,new Point(b.X,b.Y+i*k),new Point(b.Right,b.Y+i*k));
                }
                for(int x=map.OriginX;x<=Doc.Width;x+=16)
                {
                    double left=b.Left+(x+.5)*k;
                    dc.DrawLine(line,new Point(left,b.Y),new Point(left,b.Bottom));
                    for(int y=map.OriginY;y<=Doc.Height;y+=16)
                    {
                        double top=b.Top+(y+.5)*k;
                        if(x==map.OriginX)dc.DrawLine(line,new Point(b.Left,top),new Point(b.Right,top));
                        if(k*16<31 || left>ActualWidth || top>ActualHeight || left+28<0 || top+16<0) continue;
                        dc.DrawRoundedRectangle(new SolidColorBrush(Color.FromArgb(182,13,34,48)),null,new Rect(left+2,top+2,25,14),3,3);
                        Sheet.Label(dc,Doc.District(x,y),new Point(left+14,top+9),10,Brushes.White);
                    }
                }
                dc.Pop();
            }
            var r=choosing?selection:Doc.Area;
            Rect area=new Rect(b.Left+k*r.X,b.Top+k*r.Y,k*r.Width,k*r.Height);
            if(r!=Doc.Whole)
                dc.DrawGeometry(new SolidColorBrush(Color.FromArgb(105,7,15,29)),null,
                    new CombinedGeometry(GeometryCombineMode.Exclude,new RectangleGeometry(b),new RectangleGeometry(area)));
            dc.DrawRectangle(null,new Pen(Brushes.Gold,1.8),area);
            dc.Pop();
        }
    }
}
