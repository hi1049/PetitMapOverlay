using System;
using System.IO;
using System.Reflection;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Input;
using System.Windows.Markup;
using System.Windows.Interop;
using Microsoft.Win32;

namespace PetitOverlay
{
    sealed class Controller
    {
        public Window Panel;
        public Overlay Glass=new Overlay();
        public MapPane Pane=new MapPane();
        public Plan Doc {get {return Pane.Doc;}}
        public bool Visible,Locked;
        IntPtr hwnd;
        bool hKey,lKey;
        string position;
        Int32Rect previousArea;
        public T Get<T>(string name) where T:class {return (T)Panel.FindName(name);}
        Button B(string name){return Get<Button>(name);}
        TextBlock T(string name){return Get<TextBlock>(name);}
        CheckBox C(string name){return Get<CheckBox>(name);}
        static SolidColorBrush ColorFor(string hex){return new SolidColorBrush((Color)ColorConverter.ConvertFromString(hex));}
        public static Rect WorkArea(Window win)
        {
            if(!win.IsLoaded)return SystemParameters.WorkArea;
            var handle=new WindowInteropHelper(win).Handle;
            var area=System.Windows.Forms.Screen.FromHandle(handle).WorkingArea;
            var matrix=PresentationSource.FromVisual(win).CompositionTarget.TransformFromDevice;
            return new Rect(matrix.Transform(new Point(area.Left,area.Top)),matrix.Transform(new Point(area.Right,area.Bottom)));
        }
        public Controller()
        {
            using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("Panel.xaml"))
                Panel=(Window)XamlReader.Load(stream);
            var wa=SystemParameters.WorkArea;
            Panel.Height=Math.Min(Panel.Height,wa.Height-16);
            Panel.Left=wa.Right-Panel.Width-22;
            Panel.Top=wa.Y+Math.Max(0,(wa.Height-Panel.Height)*.5);
            Get<Border>("Viewport").Child=Pane;
            Pane.Changed=delegate{Refresh(true);};
            Pane.Hover=delegate(string hover){T("Position").Text=hover==""?position:hover;};
            Glass.OnLock=ToggleLock;
            Glass.OnHide=Hide;
            B("Open").Click+=delegate{
                var dialog=new OpenFileDialog{Title="지도 파일 열기",Filter="지도 및 이미지|*.json;*.planet;*.png;*.jpg;*.jpeg|모든 파일|*.*"};
                if(dialog.ShowDialog(Panel)==true) OpenFile(dialog.FileName);
            };
            Panel.AllowDrop=true;
            Panel.PreviewDragOver+=delegate(object s,DragEventArgs e){
                e.Effects=e.Data.GetDataPresent(DataFormats.FileDrop)?DragDropEffects.Copy:DragDropEffects.None; e.Handled=true;};
            Panel.Drop+=delegate(object s,DragEventArgs e){
                var list=e.Data.GetData(DataFormats.FileDrop) as string[];
                if(list!=null && list.Length>0)OpenFile(list[0]);
            };
            B("Whole").Click+=delegate{Doc.Area=Doc.Whole;Pane.ResetZoom();Refresh(true);};
            B("Snap").Click+=delegate{
                Pane.SnapSize=Pane.SnapSize==16?8:16;
                B("Snap").Content=Pane.SnapSize+"칸";
                if(Doc.Area!=Doc.Whole)
                {
                    Doc.Area=Doc.Snap(Doc.Area.X+Doc.Area.Width/2,Doc.Area.Y+Doc.Area.Height/2,Pane.SnapSize);
                    Refresh(true);
                }
            };
            B("Overview").Click+=delegate{Mode(Display.Overview);};
            B("Land").Click+=delegate{Mode(Display.Land);};
            B("Water").Click+=delegate{Mode(Display.Water);};
            B("Prev").Click+=delegate{Doc.Level--;Refresh(true);};
            B("Next").Click+=delegate{Doc.Level++;Refresh(true);};
            C("Lines").Click+=delegate{Doc.Grid=C("Lines").IsChecked==true;Glass.CanvasView.Redraw(false);};
            C("Digits").Click+=delegate{Doc.Numbers=C("Digits").IsChecked==true;Glass.CanvasView.Redraw(false);};
            C("Pin").Click+=delegate{Panel.Topmost=C("Pin").IsChecked==true;};
            Get<Slider>("OpacitySlider").ValueChanged+=delegate(object s,RoutedPropertyChangedEventArgs<double> e){
                Glass.CanvasView.Alpha=Math.Round(e.NewValue)/100.0;
                T("Alpha").Text="불투명도 "+Math.Round(e.NewValue)+"%";
                Glass.CanvasView.Redraw(false);
            };
            B("Action").Click+=delegate{if(!Visible)Show();else ToggleLock();};
            B("Hide").Click+=delegate{if(Visible)Hide();else Show();};
            B("Reset").Click+=delegate{
                Glass.Reset(WorkArea(Panel)); if(!Visible){Locked=false; Show();} else if(Locked)ToggleLock();
            };
            Panel.SourceInitialized+=delegate{
                hwnd=new WindowInteropHelper(Panel).Handle;
                HwndSource.FromHwnd(hwnd).AddHook(Hotkey);
                hKey=Native.RegisterHotKey(hwnd,101,0x4003,0x48);
                lKey=Native.RegisterHotKey(hwnd,102,0x4003,0x4c);
                T("Keys").Text=(lKey?"Ctrl+Alt+L  고정 / 조정":"고정 키 사용 중")+"     "+(hKey?"Ctrl+Alt+H  숨김 / 표시":"숨김 키 사용 중");
            };
            Panel.Closed+=delegate{
                if(hKey)Native.UnregisterHotKey(hwnd,101);
                if(lKey)Native.UnregisterHotKey(hwnd,102);
                Glass.Exiting=true;Glass.Close();
            };
            Bind(Plan.Demo());
        }
        IntPtr Hotkey(IntPtr handle,int msg,IntPtr w,IntPtr l,ref bool handled)
        {
            if(msg==0x312 && Panel.IsEnabled)
            {
                if(w.ToInt32()==101){if(Visible)Hide();else Show(); handled=true;}
                if(w.ToInt32()==102){if(Visible)ToggleLock();else Show(); handled=true;}
            }
            return IntPtr.Zero;
        }
        void OpenFile(string path)
        {
            try { Bind(Plan.Load(path)); }
            catch(Exception ex){
                var reason=ex is InvalidDataException || ex is IOException || ex is UnauthorizedAccessException ? ex.Message:
                    "파일을 읽지 못했습니다. 쁘띠 메이커의 지도 JSON이나 PNG, JPG 파일을 선택하세요.";
                MessageBox.Show(Panel,reason,"지도 열기",MessageBoxButton.OK,MessageBoxImage.Information);
            }
        }
        public void Import(string path){OpenFile(path);}
        public void Bind(Plan plan)
        {
            Hide();Locked=false;
            Pane.Doc=plan;Pane.ResetZoom();
            Glass.CanvasView.Plan=plan;Glass.Quad=null;
            T("Filename").Text=plan.Name; T("Filename").ToolTip=plan.Name;
            T("Info").Text=plan.Width+" × "+plan.Height+(plan.IsImage?" px  ·  이미지":"칸   ·   최고 "+plan.Highest+"층");
            T("MapTip").Text=plan.IsImage?"드래그로 그림 일부 선택 · 휠 확대 · 우클릭 복귀":"클릭으로 구역 선택 · 드래그로 범위 지정 · 휠 확대";
            Get<StackPanel>("MapControls").Visibility=plan.IsImage?Visibility.Collapsed:Visibility.Visible;
            B("Snap").Visibility=plan.IsImage?Visibility.Collapsed:Visibility.Visible;
            C("Lines").IsEnabled=C("Digits").IsEnabled=!plan.IsImage;
            C("Lines").IsChecked=plan.Grid; C("Digits").IsChecked=plan.Numbers;
            B("Land").IsEnabled=plan.Highest>=2;
            Refresh(false);
        }
        public void Mode(Display mode)
        {
            if(Doc.IsImage)return;
            if(mode==Display.Water && Doc.Mode!=mode) SelectFirstWater();
            if(mode==Display.Land && Doc.Mode==Display.Water)Doc.Level=2;
            Doc.Mode=mode;Refresh(true);
        }
        void SelectFirstWater()
        {
            int first=11;
            var r=Doc.Area;
            for(int y=r.Y;y<r.Y+r.Height;y++) for(int x=r.X;x<r.X+r.Width;x++)
            {
                int i=y*Doc.Width+x;
                if(Doc.Map.Water[i])first=Math.Min(first,Doc.Map.Levels[i]);
            }
            Doc.Level=first==11?1:first;
        }
        public void Refresh(bool redraw)
        {
            Plan d=Doc;
            if(d.Mode==Display.Water && previousArea!=d.Area)SelectFirstWater();
            bool land=d.Mode==Display.Land,overview=d.Mode==Display.Overview;
            int min=land?2:1;
            d.Level=Math.Max(min,Math.Min(d.Highest,d.Level));
            if(redraw)d.Update();
            foreach(Display mode in Enum.GetValues(typeof(Display)))
            {
                Button b=B(mode.ToString());
                b.Background=mode==d.Mode?ColorFor("#D5F3E8"):Brushes.White;
                b.BorderBrush=ColorFor(mode==d.Mode?"#57BAA1":"#D2E0DF");
            }
            var r=d.Area;
            if (Glass.Quad!=null && (r.Width!=previousArea.Width || r.Height!=previousArea.Height))
                Glass.Reset(WorkArea(Panel));
            previousArea=r;
            string place=d.Area==d.Whole?"전체":d.District(r.X,r.Y);
            string end=d.District(r.X+r.Width-1,r.Y+r.Height-1);
            if(!d.IsImage && d.Area!=d.Whole && end!=place)place+="–"+end;
            position=place+"  ·  "+r.Width+" × "+r.Height+(d.IsImage?" px":"칸");
            T("Position").Text=position;
            T("Position").ToolTip="왼쪽 위 좌표 (0부터)   X "+r.X+"   Y "+r.Y;
            T("Level").Text=overview?"전체":d.Level+"층";
            B("Prev").IsEnabled=!overview && d.Level>min;
            B("Next").IsEnabled=!overview && d.Level<d.Highest;
            T("Legend").Text=overview?"초록~보라  높이   ·   파랑  물   ·   회색  광장":
                (land?"초록  쌓을 땅 "+d.Marked+"칸   ·   노랑  모서리":"파랑  "+d.Level+"층 물길 "+d.Marked+"칸");
            Pane.InvalidateVisual();
            Glass.CanvasView.Redraw(true);
            State();
        }
        public void Show()
        {
            if(Glass.Quad==null) Glass.Reset(WorkArea(Panel));
            Glass.Show();Visible=true;Glass.SetEditing(!Locked);
            KeepPanelAbove();State();
        }
        void KeepPanelAbove()
        {
            if(Panel.Topmost && Panel.IsVisible && Panel.WindowState!=WindowState.Minimized)
            {
                Panel.Topmost=false;Panel.Topmost=true;
            }
        }
        public void ToggleLock()
        {
            Locked=!Locked;
            Glass.SetEditing(!Locked);
            if(!Locked) KeepPanelAbove();
            State();
        }
        public void Hide()
        {
            if(Visible) Glass.Hide();
            Visible=false;State();
        }
        void State()
        {
            if(Doc==null)return;
            T("Status").Text=!Visible?"도면 꺼짐":Locked?"클릭 통과":"위치 조정";
            Get<Border>("StateBox").Background=ColorFor(!Visible?"#E2EDEA":Locked?"#C3F5DD":"#FFE8BC");
            B("Hide").IsEnabled=Glass.Quad!=null;
            B("Hide").Content=Visible || Glass.Quad==null?"숨기기":"다시 표시";
            B("Action").Content=!Visible?(Locked?"고정한 도면 표시":"도면 띄우기"):Locked?"위치 다시 맞추기":"고정하고 클릭 통과";
            T("Hint").Text=!Visible?
                (Doc.IsImage?"그림은 그대로 표시됩니다. 층별로 보려면 지도 JSON을 여세요.":
                 Doc.Map.TemplateId==null?"연습용 지도입니다. 내 지도는 쁘띠 메이커의 Save and share → Keep working에서 JSON으로 저장하세요.":
                 "작은 구역을 선택해 도면을 띄우고 게임의 산·물 격자에 맞춰 보세요. 지도 우클릭으로 확대를 초기화합니다."):
                Locked?"도면을 통과해 아래 창을 클릭할 수 있습니다. 카메라나 층이 바뀌면 다시 맞추세요.":
                "도면 안을 끌어 이동 · 꼭짓점으로 모양 조절\n휠로 크기 조절 · Ctrl+휠 회전 · 우클릭 고정";
        }
    }

    static class Program
    {
        [STAThread] public static void Main(string[] args)
        {
            var app=new Application{ShutdownMode=ShutdownMode.OnMainWindowClose};
            var controller=new Controller();
            app.MainWindow=controller.Panel;
            if(args.Length==1) controller.Panel.Loaded+=delegate{controller.Import(args[0]);};
            app.Run(controller.Panel);
        }
    }
}
