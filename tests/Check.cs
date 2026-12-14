using System;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Interop;
using System.Windows.Threading;
using System.Runtime.InteropServices;
using System.Linq;

namespace PetitOverlay
{
    static class Check
    {
        static string output;
        [StructLayout(LayoutKind.Sequential)] struct XY {public int X,Y;}
        [DllImport("user32.dll")]static extern IntPtr WindowFromPoint(XY p);
        static void Assert(bool test,string label)
        {
            if(!test) throw new Exception(label);
            Console.WriteLine("PASS  "+label);
        }
        static void Pump(int ms)
        {
            var frame=new DispatcherFrame();
            var timer=new DispatcherTimer();
            timer.Interval=TimeSpan.FromMilliseconds(ms);
            timer.Tick+=delegate{timer.Stop();frame.Continue=false;};
            timer.Start();
            Dispatcher.PushFrame(frame);
        }
        static void Capture(FrameworkElement root,string name,Brush background)
        {
            root.UpdateLayout();
            int w=(int)Math.Ceiling(root.ActualWidth),h=(int)Math.Ceiling(root.ActualHeight);
            var target=new RenderTargetBitmap(w,h,96,96,PixelFormats.Pbgra32);
            var v=new DrawingVisual();
            using(var dc=v.RenderOpen())
            {
                dc.DrawRectangle(background,null,new Rect(0,0,w,h));
                dc.DrawRectangle(new VisualBrush(root),null,new Rect(0,0,w,h));
            }
            target.Render(v);
            var encoder=new PngBitmapEncoder();
            encoder.Frames.Add(BitmapFrame.Create(target));
            using(var stream=File.Create(Path.Combine(output,name+".png"))) encoder.Save(stream);
        }
        // Render the actual practice controls on a plain backing window.
        // Does not capture a screen, a game or another application's contents.
        static void PracticePreview(Controller ctl,FrameworkElement view)
        {
            var sheet=ctl.Glass.CanvasView;
            var pts=sheet.Points;
            sheet.Points=new[]{new Point(85,72),new Point(494,95),new Point(543,461),new Point(21,421)};
            sheet.Redraw(true);Pump(30);
            var picture=new DrawingVisual();
            using(var dc=picture.RenderOpen())
            {
                var backdrop=new LinearGradientBrush(Color.FromRgb(117,150,119),Color.FromRgb(69,104,94),55);
                dc.DrawRectangle(backdrop,null,new Rect(0,0,960,690));
                dc.DrawRectangle(new VisualBrush(sheet),null,new Rect(16,76,560,560));
                dc.DrawRoundedRectangle(new SolidColorBrush(Color.FromRgb(245,248,248)),null,new Rect(581,11,367,668),14,14);
                dc.DrawRectangle(new VisualBrush(view){Stretch=Stretch.Uniform},null,new Rect(598,27,333,636));
            }
            var bitmap=new RenderTargetBitmap(960,690,96,96,PixelFormats.Pbgra32);
            bitmap.Render(picture);
            var png=new PngBitmapEncoder();
            png.Frames.Add(BitmapFrame.Create(bitmap));
            using(var f=File.Create(Path.Combine(output,"practice.png")))png.Save(f);
            sheet.Points=pts;sheet.Redraw(true);
        }
        static void CheckWaterAreas(Controller ctl)
        {
            var d=ctl.Doc;
            Array.Clear(d.Map.Water,0,d.Map.Water.Length);
            int left=3*d.Width+3,right=left+8;
            d.Map.Water[left]=d.Map.Water[right]=true;
            d.Map.Levels[left]=d.Map.BaseLevels[left]=1;
            d.Map.Levels[right]=d.Map.BaseLevels[right]=3;
            d.Area=new Int32Rect(0,0,8,8);
            ctl.Mode(Display.Water);
            Assert(d.Level==1 && d.Marked==1,"water at level 1");
            d.Area=new Int32Rect(8,0,8,8);
            ctl.Pane.Changed();
            Assert(d.Level==3 && d.Marked==1,"water follows same-size area change");
            d.Level=2;ctl.Refresh(true);
            Assert(d.Level==2 && d.Marked==0,"explicit water layer survives redraw");
            d.Area=new Int32Rect(16,0,8,8);
            ctl.Pane.Changed();
            Assert(d.Level==1 && d.Marked==0,"no water shows level 1");
            d.Area=d.Whole;ctl.Refresh(true);
            Assert(d.Level==1 && d.Marked==1,"water returns to lowest layer on whole map");
            ctl.Bind(Plan.Demo());
        }
        [STAThread]
        public static int Main(string[] args)
        {
            output=args[0]; var app=new Application{ShutdownMode=ShutdownMode.OnExplicitShutdown};
            Controller ctl=null;
            Window dummy=null;
            try
            {
                var q=new[]{new Point(28,20),new Point(327,42),new Point(360,280),new Point(4,245)};
                var pr=new Projection(q);
                Assert(Projection.Valid(q) && (pr.At(0,0)-q[0]).Length<.001 && (pr.At(1,0)-q[1]).Length<.001 &&
                    (pr.At(1,1)-q[2]).Length<.001 && (pr.At(0,1)-q[3]).Length<.001,"projective mapping");
                var sample=Plan.Demo();
                var texture=pr.Warp(sample,390,300,1);
                var result=new int[390*300];texture.CopyPixels(result,390*4,0);
                int probes=0;
                for(int y=0;y<sample.Height;y++) for(int x=0;x<sample.Width;x++)
                {
                    var b=pr.At((x+.5)/sample.Width,(y+.5)/sample.Height);
                    if(result[(int)b.Y*390+(int)b.X]==sample.Pixels[(int)((y+.5)*sample.PixelHeight/sample.Height)*sample.PixelWidth+(int)((x+.5)*sample.PixelWidth/sample.Width)]) probes++;
                }
                Assert(probes==768,"warped sampling all demo cells");
                ctl=new Controller();
                CheckWaterAreas(ctl);
                if(args[0]=="--logic")return 0;
                var panel=ctl.Panel;panel.ShowActivated=false;panel.ShowInTaskbar=false;panel.Left=-21000;panel.Top=-18000;panel.Show();Pump(95);
                var view=(FrameworkElement)panel.Content;
                Capture(view,"panel",Brushes.White);
                Console.WriteLine("Panel content: "+view.ActualWidth+" x "+view.ActualHeight+" scroll "+((ScrollViewer)view).ScrollableHeight);
                var card=ctl.Glass;
                var bg=new SolidColorBrush(Color.FromRgb(137,158,116));
                card.Reset(new Rect(-19000,-18000,1200,890));
                ctl.Show();Pump(80);
                Capture(card.CanvasView,"edit",bg);
                var p0=card.Quad[0];var oldSize=(card.Quad[2]-p0).Length;
                for(int step=0;step<4;step++)card.Rotate(90);
                Assert((p0-card.Quad[0]).Length<.01,"rotate around centre");
                card.Nudge(5,5); card.Scale(.8,card.Quad[0]);Pump(15);
                Assert(Math.Abs((card.Quad[2]-card.Quad[0]).Length/oldSize-.8)<.001,"resize");
                ctl.Doc.Area=ctl.Doc.Snap(3,4,16); ctl.Refresh(true);
                Assert(Math.Abs((card.Quad[1]-card.Quad[0]).Length-(card.Quad[2]-card.Quad[1]).Length)<.01,"16 by 16 aspect after crop");
                ctl.Doc.Area=ctl.Doc.Box(8,4,23,19);ctl.Refresh(true);Pump(30);
                PracticePreview(ctl,view);
                ctl.Doc.Area=ctl.Doc.Whole;ctl.Refresh(true);
                ctl.ToggleLock();Pump(40);
                Capture(card.CanvasView,"locked",bg);
                Assert(ctl.Locked && !card.CanvasView.Editing,"locked mode");
                ctl.Hide();ctl.Show();Assert(ctl.Locked && ctl.Visible,"toggle visibility keeps lock");
                ctl.Bind(Plan.Load(Path.Combine(output,"panel.png")));Assert(ctl.Doc.IsImage && !ctl.Visible,"image import");
                ctl.Doc.Area=ctl.Doc.Box(5,10,18,33);ctl.Refresh(true);
                Assert(ctl.Doc.Pixels.Length==14*24,"image crop");
                var t=Plan.Load(Path.Combine(output,"manual-terrain-cuts.json-full.json"));
                int stepSize=t.PixelWidth/t.Width;
                int checkIndex=65*stepSize*t.PixelWidth+79*stepSize;
                int plazaColor=unchecked((int)0xFF99A8BEu);
                Assert(t.Pixels[checkIndex]!=plazaColor && t.Pixels[checkIndex+stepSize/2]==plazaColor,"half-cell plaza offset");
                ctl.Bind(t);
                t.Area=t.Snap(84,42,16);
                Assert(t.Area.Width==16 && t.Area.Height==16 && t.District(t.Area.X,t.Area.Y)=="E7","map area and grid origin");
                ctl.Mode(Display.Land);t.Level=4;ctl.Refresh(true);
                int low=t.Marked;Assert(low>0,"land layer");
                t.Level=5;ctl.Refresh(true);
                Assert(t.Marked<=low,"upward footprint");
                t.Area=t.Whole;ctl.Mode(Display.Water);t.Level=2;ctl.Refresh(true);
                Assert(t.Marked>=9,"elevated water");
                ctl.Bind(Plan.Load(Path.Combine(output,"hexia-designed-13-r70.json-min.json")));
                ctl.Doc.Area=ctl.Doc.Snap(53,49,16);ctl.Refresh(true);
                card.Reset(new Rect(-19000,-18000,1200,890)); ctl.Show(); ctl.ToggleLock();Pump(70);
                Capture(view,"real",Brushes.White);Capture(card.CanvasView,"real_overlay",bg);
                ctl.Bind(Plan.Demo());
                Rect wa=SystemParameters.WorkArea;
                var rc=new Rect(wa.Left+18,wa.Top+18,295,190);
                dummy=new Window{Left=rc.Left,Top=rc.Top,Width=rc.Width,Height=rc.Height,Topmost=true,ShowActivated=false,
                    ShowInTaskbar=false,WindowStartupLocation=WindowStartupLocation.Manual,WindowStyle=WindowStyle.None,
                    Background=bg,ResizeMode=ResizeMode.NoResize};
                dummy.Show();card.Reset(rc);ctl.Show();Pump(135);
                var center=card.PointToScreen(new Point(card.ActualWidth/2,card.ActualHeight/2));
                var pt=new XY{X=(int)center.X,Y=(int)center.Y};
                var under=new WindowInteropHelper(dummy).Handle;
                var top=new WindowInteropHelper(card).Handle;
                var a=WindowFromPoint(pt);
                ctl.ToggleLock();Pump(85);
                var b2=WindowFromPoint(pt);
                var style=Native.GetStyle(top,Native.Style);
                ctl.ToggleLock();Pump(60);
                var c=WindowFromPoint(pt);
                ctl.Hide();dummy.Close();dummy=null;
                Console.WriteLine("expected: "+top+" / "+under+" / "+top+" observed: "+a+" / "+b2+" / "+c);
                Assert((style&Native.Through)!=0 && (style&Native.NoActivate)!=0,"click-through & nonactivating window flags");
                Assert(a==top && b2==under && c==top,"Win32 hit test: overlay -> underlying test window -> overlay");
                return 0;
            }
            catch(Exception e){Console.WriteLine(e);return 1;}
            finally{if(dummy!=null)dummy.Close();if(ctl!=null)ctl.Panel.Close();app.Shutdown();}
        }
    }
}
