using System;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Globalization;

namespace PetitOverlay
{
    // A projective transformation from the unit square to a convex quadrilateral.
    sealed class Projection
    {
        readonly double a,b,c,d,e,f,g,h;
        public Projection(Point[] p)
        {
            c=p[0].X; f=p[0].Y;
            var u=p[1]-p[2]; var v=p[3]-p[2]; var k=p[0]-p[1]+(p[2]-p[3]);
            double den=Vector.CrossProduct(u,v);
            g=Vector.CrossProduct(k,v)/den;
            h=Vector.CrossProduct(u,k)/den;
            a=p[1].X*(1+g)-c; b=p[3].X*(1+h)-c;
            d=p[1].Y*(1+g)-f; e=p[3].Y*(1+h)-f;
        }
        public Point At(double x,double y)
        {
            double z=1+g*x+h*y;
            return new Point((a*x+b*y+c)/z,(d*x+e*y+f)/z);
        }
        public static bool Valid(Point[] p)
        {
            if(p==null || p.Length!=4)return false;
            for(int i=0;i<4;i++)
            {
                // Guard renderer numeric precision, not the source map size.
                if(!(Math.Abs(p[i].X)<10000000 && Math.Abs(p[i].Y)<10000000))return false;
                Vector u=p[(i+1)%4]-p[i],v=p[(i+2)%4]-p[(i+1)%4];
                if(u.Length<1 || Vector.CrossProduct(u,v)<.08*u.Length*v.Length) return false;
            }
            return true;
        }
        public static bool Intersects(Point[] p,Rect viewport)
        {
            // Caller already intersects the axis-aligned bounds. Check the
            // four remaining separating axes, perpendicular to the quad edges.
            Point center=new Point(viewport.Left+viewport.Width/2,viewport.Top+viewport.Height/2);
            for(int i=0;i<4;i++)
            {
                Vector edge=p[(i+1)%4]-p[i];
                double span=(Math.Abs(edge.X)*viewport.Height+Math.Abs(edge.Y)*viewport.Width)/2;
                if(Vector.CrossProduct(edge,center-p[i])+span<=0)return false;
            }
            return true;
        }
        public bool Affine {get {return Math.Abs(g)+Math.Abs(h)<1e-10;}}
        public Matrix SourceMatrix(int width,int height)
        {
            return new Matrix(a/width,d/width,b/height,e/height,c,f);
        }
        public Rect VisibleRange(Rect viewport,int cols,int rows)
        {
            // Inverse-project screen corners to a conservative index range.
            // Fall back to the full map if a vanishing line crosses the view.
            Rect all=new Rect(0,0,cols,rows);
            Rect r=Rect.Empty;
            for(int i=0;i<4;i++)
            {
                double x=(i&1)==0?viewport.Left:viewport.Right;
                double y=(i&2)==0?viewport.Top:viewport.Bottom;
                double z=(d*h-e*g)*x+(b*g-a*h)*y+a*e-b*d;
                if(z<=0)return all;
                double u=((e-f*h)*x+(c*h-b)*y+b*f-c*e)/z;
                double v=((f*g-d)*x+(a-c*g)*y+c*d-a*f)/z;
                r.Union(new Point(u*cols,v*rows));
            }
            r.Inflate(1,1);
            r.Intersect(all);
            return r;
        }
        // Inverse sampling in premultiplied BGRA. Rebuilt on projection or map
        // changes only, never on a timer. Bound the cost of high-DPI displays.
        public BitmapSource Warp(Plan plan,double w,double ht,double scale)
        {
            double s=Math.Min(scale,Math.Sqrt(3400000/(w*ht)));
            int nx=(int)Math.Ceiling(w*s),ny=(int)Math.Ceiling(ht*s);
            int sw=plan.PixelWidth,sh=plan.PixelHeight;
            int[] input=plan.Pixels, result=new int[nx*ny];
            double step=w/nx, ix=(e-f*h)*step,iy=(f*g-d)*step,iz=(d*h-e*g)*step;
            for(int y=0;y<ny;y++)
            {
                double t=(y+.5)*ht/ny;
                double x0=ix*.5+(c*h-b)*t+b*f-c*e;
                double y0=iy*.5+(a-c*g)*t+c*d-a*f;
                double z0=iz*.5+(b*g-a*h)*t+a*e-b*d;
                int row=y*nx;
                for(int x=0;x<nx;x++,x0+=ix,y0+=iy,z0+=iz)
                {
                    if(z0<=0 || x0<0 || y0<0 || x0>=z0 || y0>=z0) continue;
                    int sx=(int)(x0*sw/z0), sy=(int)(y0*sh/z0);
                    if(sx<sw && sy<sh) result[row+x]=input[sy*sw+sx];
                }
            }
            return Plan.Bitmap(result,nx,ny);
        }
    }

    sealed class Sheet : FrameworkElement
    {
        public const string DefaultEditingHint = "드래그로 이동   ·   우클릭 고정";
        public string EditingHint = DefaultEditingHint;
        public CultureInfo HintCulture = CultureInfo.CurrentUICulture;
        public Plan Plan;
        public bool Editing;
        public double Alpha=.60;
        public Point[] Points;
        public int Handle=-1;
        public bool Cropped;
        public bool GridOverlay=false;
        public bool ObjectGrid=false;
        public int GridColumns,GridRows;
        public byte[] GridLabels=null;
        BitmapSource warp,source;
        int[] cachedPixels;
        readonly FormattedText[,] digits=new FormattedText[19,11];
        public Sheet(){ClipToBounds=true;}
        public void Redraw(bool reset) { if(reset) warp=null; InvalidateVisual(); }
        static readonly Pen Outline=new Pen(new SolidColorBrush(Color.FromRgb(36,242,197)),2);
        static readonly Brush Ink=new SolidColorBrush(Color.FromRgb(17,37,57));
        static readonly Brush Mint=new SolidColorBrush(Color.FromRgb(98,255,207));
        static readonly Typeface Face=new Typeface(new FontFamily("Segoe UI"),FontStyles.Normal,FontWeights.Bold,FontStretches.Normal);
        public static void Label(DrawingContext dc,string text,Point center,double size,Brush ink)
        {
            var glyph=new FormattedText(text,CultureInfo.InvariantCulture,FlowDirection.LeftToRight,Face,size,ink,1.0);
            dc.DrawText(glyph,new Point(center.X-glyph.Width*.5,center.Y-glyph.Height*.5));
        }
        protected override void OnRender(DrawingContext dc)
        {
            if(Plan==null || Points==null || ActualWidth<1 || ActualHeight<1) return;
            var p=Points;
            var H=new Projection(p);
            var bounds=new Rect(0,0,ActualWidth,ActualHeight);
            if(Editing) dc.DrawRectangle(new SolidColorBrush(Color.FromArgb(2,0,0,0)),null,bounds);
            if(cachedPixels!=Plan.Pixels){cachedPixels=null;source=null;}
            dc.PushOpacity(Alpha);
            if(H.Affine)
            {
                // A browser frame is decoded only once. Move a clipped WPF
                // image on pan/rotate instead of allocating a screen bitmap.
                if(source==null)
                {
                    cachedPixels=Plan.Pixels;
                    source=Plan.Bitmap(cachedPixels,Plan.PixelWidth,Plan.PixelHeight);
                }
                dc.PushTransform(new MatrixTransform(H.SourceMatrix(source.PixelWidth,source.PixelHeight)));
                dc.DrawImage(source,new Rect(0,0,source.PixelWidth,source.PixelHeight));
                dc.Pop();
            }
            else
            {
                if(warp==null)
                {
                    var src=PresentationSource.FromVisual(this);
                    warp=H.Warp(Plan,ActualWidth,ActualHeight,src==null?1:src.CompositionTarget.TransformToDevice.M11);
                }
                dc.DrawImage(warp,bounds);
            }
            if(!Plan.IsImage || (GridColumns>0 && GridRows>0 && (GridOverlay || GridLabels!=null)))
                DrawDetails(dc,H,bounds);
            dc.Pop();
            if(!Editing) return;
            for(int i=0;i<4;i++)
            {
                dc.DrawLine(new Pen(Ink,4),p[i],p[(i+1)%4]);
                dc.DrawLine(Outline,p[i],p[(i+1)%4]);
            }
            for(int i=0;i<4;i++)
            {
                dc.DrawEllipse(i==Handle?Brushes.Gold:Mint,new Pen(Ink,2),p[i],10,10);
                Label(dc,(i+1).ToString(),p[i],11,Ink);
            }
            if(Cropped && bounds.Width>=235 && bounds.Height>=65)
            {
                var tip=new FormattedText(EditingHint,HintCulture,FlowDirection.LeftToRight,
                    new Typeface("Segoe UI"),12,Brushes.White,1.0);
                tip.MaxTextWidth=bounds.Width-52;
                dc.DrawRoundedRectangle(Ink,null,new Rect(14,14,tip.Width+24,tip.Height+12),7,7);
                dc.DrawText(tip,new Point(26,20));
            }
        }
        void DrawDetails(DrawingContext dc,Projection H,Rect bounds)
        {
            var r=Plan.Area;
            bool image=Plan.IsImage;
            int w=image?GridColumns:r.Width,h=image?GridRows:r.Height;
            if(w<1 || h<1 || w>4096 || h>4096)return;
            var visible=H.VisibleRange(bounds,w,h);
            if(visible.IsEmpty)return;
            int x0=(int)Math.Floor(visible.Left), x1=(int)Math.Ceiling(visible.Right);
            int y0=(int)Math.Floor(visible.Top), y1=(int)Math.Ceiling(visible.Bottom);
            double unit=Math.Min((H.At(1,.5)-H.At(0,.5)).Length/w,(H.At(.5,1)-H.At(.5,0)).Length/h);
            if(image?GridOverlay:Plan.Grid)
            {
                var dark=new Pen(new SolidColorBrush(Color.FromArgb(155,7,29,43)),1.65);
                var light=new Pen(new SolidColorBrush(Color.FromArgb(226,255,255,250)),.85);
                var major=new Pen(Brushes.White,1.7);
                int skip=unit<4?8:unit<8?4:1;
                for(int axis=0;axis<2;axis++)
                {
                    int n=axis==0?w:h;
                    int start=axis==0?x0:y0,end=axis==0?x1:y1;
                    for(int x=start;x<=end;x++)
                    {
                        if(x%skip!=0 && x<n) continue;
                        double u=(x+(image && ObjectGrid ? .5 : 0))/n;
                        if(u>1)continue;
                        Point l=axis==0?H.At(u,y0/(double)h):H.At(x0/(double)w,u);
                        Point t=axis==0?H.At(u,y1/(double)h):H.At(x1/(double)w,u);
                        dc.DrawLine(dark,l,t); dc.DrawLine(x%4==0 || x==n?major:light,l,t);
                    }
                }
            }
            if(image?(GridLabels==null || GridLabels.Length!=w*h):!Plan.Numbers)return;
            if(unit<13 && H.Affine)return;
            bounds.Inflate(14,14);
            for(int y=y0;y<y1;y++) for(int x=x0;x<x1;x++)
            {
                int label;
                if(image) label=GridLabels[y*w+x];
                else
                {
                    int i=(y+r.Y)*Plan.Width+x+r.X;
                    if (!Plan.ShowCell(i) || Plan.IsFixed(i)) continue;
                    bool patch=Plan.Map.PatchOnly[i] && (Plan.Mode!=Display.Land || Plan.Level>Plan.Altitude(i));
                    label=patch?255:Plan.Mode==Display.Land?Plan.Level:Plan.Altitude(i);
                }
                if(label<1 || (label>10 && label!=255))continue;
                double u=(x+.5)/w,v=(y+.5)/h;
                var center=H.At(u,v);
                if(!bounds.Contains(center))continue;
                double cell=Math.Min((H.At(u+.5/w,v)-H.At(u-.5/w,v)).Length,
                                     (H.At(u,v+.5/h)-H.At(u,v-.5/h)).Length);
                if(cell<13) continue;
                int font=(int)Math.Round(Math.Max(9,Math.Min(18,cell*.47)));
                if (label==255) dc.DrawEllipse(Brushes.Gold,new Pen(Ink,1.6),center,3,3);
                else
                {
                    var glyph=digits[font,label];
                    if(glyph==null)
                        digits[font,label]=glyph=new FormattedText(label.ToString(CultureInfo.InvariantCulture),CultureInfo.InvariantCulture,
                            FlowDirection.LeftToRight,Face,font,Brushes.White,1.0);
                    dc.DrawEllipse(Ink,null,center,font*(label==10?.79:.69),font*.69);
                    dc.DrawText(glyph,new Point(center.X-glyph.Width*.5,center.Y-glyph.Height*.5));
                }
            }
        }
    }
}
