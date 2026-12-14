using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Reflection;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Forms = System.Windows.Forms;

namespace PetitOverlay
{
    // The web page owns the document and renders a transparent PNG. This
    // process only displays that PNG in its own movable desktop window.
    sealed partial class WebHost
    {
        readonly Overlay glass = new Overlay();
        readonly JavaScriptSerializer json = new JavaScriptSerializer();
        bool locked, quitting;
        int alpha = 60;
        LocalBridge bridge;
        string template;
        static string language = "ko";
        static string planet = "hexia";
        static string updates = "on";

        static bool KnownLanguage(string code)
        {
            return code == "ko" || code == "en" || code == "ja" || code == "zh-CN" || code == "zh-TW";
        }

        static bool KnownPlanet(string code)
        {
            return code == "hexia" || code == "tafa";
        }

        static bool KnownUpdates(string code)
        {
            return code == "off" || code == "on";
        }

        // The random loopback port changes with each launch. Only allowlisted
        // startup preferences persist, never a URL or map data.
        static bool Preference(string name, ref string value, Predicate<string> known, bool save)
        {
#if TEST_HOST
            return true; // never read or alter a user's desktop settings in tests
#else
            try
            {
                string root = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                if (string.IsNullOrEmpty(root)) return false;
                string dir = Path.Combine(root, "PetitOverlay");
                string file = Path.Combine(dir, name);
                if (save)
                {
                    Directory.CreateDirectory(dir);
                    File.WriteAllText(file, value, Encoding.ASCII);
                }
                else if (File.Exists(file) && new FileInfo(file).Length <= 16)
                {
                    string code = File.ReadAllText(file).Trim();
                    if (known(code)) value = code;
                }
                return true;
            }
            catch (IOException) { return false; }
            catch (UnauthorizedAccessException) { return false; }
            catch (System.Security.SecurityException) { return false; }
#endif
        }

        string LocalizedPage()
        {
            // Only allowlisted codes can reach the inline script.
            return template.Replace("<head>", "<head>\n<script>globalThis.PetitHostLang='" + language +
                "';globalThis.PetitHostPlanet='" + planet + "';globalThis.PetitHostUpdates=" +
                (updates == "on" ? "true" : "false") + ";</script>");
        }

        static string Pick(string english, string japanese, string simplified, string traditional)
        {
            switch (language)
            {
                case "ja": return japanese;
                case "zh-CN": return simplified;
                case "zh-TW": return traditional;
                default: return english;
            }
        }

        // Keep grid validation and the last alignment error in their original
        // form until display so a language change also updates old errors.
        static string L(string korean)
        {
            if (language == "ko" || korean == null) return korean;
            switch (korean)
            {
                case "웹 도우미를 시작할 수 없습니다.":
                    return Pick("The desktop helper could not start.", "デスクトップヘルパーを起動できませんでした。", "无法启动桌面助手。", "無法啟動桌面小幫手。");
                case "쁘띠 맵 오버레이":
                    return "Petit Map Overlay";
                case Sheet.DefaultEditingHint:
                    return Pick("Drag to move  ·  Right-click to lock", "ドラッグで移動  ·  右クリックで固定", "拖动以移动  ·  右键锁定", "拖曳移動  ·  按右鍵鎖定");
                case "웹 화면이 없습니다.":
                    return Pick("The embedded web page is missing.", "内蔵のウェブページが見つかりません。", "找不到内置网页。", "找不到內建網頁。");
                case "웹 화면의 연결 설정을 찾지 못했습니다.":
                    return Pick("The web page has no connection settings.", "ウェブページの接続設定が見つかりません。", "找不到网页的连接设置。", "找不到網頁的連線設定。");
                case "기본 브라우저를 열지 못했습니다. 이 PC의 브라우저에서 아래 주소를 여세요.":
                    return Pick("The default browser could not start. Open the address below in a browser on this PC.", "既定のブラウザーを起動できませんでした。この PC のブラウザーで次のアドレスを開いてください。", "无法打开默认浏览器。请用此电脑上的浏览器打开以下地址。", "無法開啟預設瀏覽器。請用這台電腦上的瀏覽器開啟以下網址。");
                case "Ctrl+C로 안내문을 복사할 수 있습니다.":
                    return Pick("Press Ctrl+C to copy this message.", "Ctrl+C でこのメッセージをコピーできます。", "按 Ctrl+C 可复制此消息。", "按 Ctrl+C 即可複製這則訊息。");
                case "웹 화면 열기":
                    return Pick("Open web editor", "ウェブエディターを開く", "打开网页编辑器", "開啟網頁編輯器");
                case "도면 표시":
                    return Pick("Show overlay", "図面を表示", "显示图纸", "顯示圖紙");
                case "고정하고 클릭 통과":
                    return Pick("Lock and pass clicks through", "固定してクリックを透過", "锁定并允许点击穿透", "鎖定並允許點擊穿透");
                case "도우미 종료":
                    return Pick("Quit Petit Map Overlay", "Petit Map Overlay を終了", "退出 Petit Map Overlay", "結束 Petit Map Overlay");
                case "도면 숨기기":
                    return Pick("Hide overlay", "図面を隠す", "隐藏图纸", "隱藏圖紙");
                case "위치 다시 맞추기":
                    return Pick("Adjust position", "位置を調整", "调整位置", "調整位置");
                case "쁘띠 맵 오버레이 · 두 번 클릭해 웹 화면 열기":
                    return Pick("Petit Map Overlay · Double-click to open the web editor", "Petit Map Overlay · ダブルクリックでウェブエディターを開く", "Petit Map Overlay · 双击打开网页编辑器", "Petit Map Overlay · 按兩下開啟網頁編輯器");
                case "도면을 표시하지 못했습니다. 크기를 줄여 다시 보내세요.":
                    return Pick("Could not display the plan. Reduce its size and send it again.", "図面を表示できませんでした。サイズを小さくして再送してください。", "无法显示图纸。请缩小后重新发送。", "無法顯示圖紙。請縮小尺寸後重新傳送。");
                case "도우미가 종료되었습니다.":
                    return Pick("The desktop helper has closed.", "デスクトップヘルパーが終了しました。", "桌面助手已关闭。", "桌面小幫手已關閉。");
                case "도우미가 종료 중입니다.":
                    return Pick("The desktop helper is closing.", "デスクトップヘルパーを終了しています。", "桌面助手正在关闭。", "正在關閉桌面小幫手。");
                case "상태 확인 요청이 올바르지 않습니다.":
                    return Pick("Invalid status request.", "ステータスの取得要求が正しくありません。", "状态请求无效。", "狀態查詢要求無效。");
                case "올바르지 않은 명령입니다.":
                    return Pick("Invalid command.", "コマンドが正しくありません。", "命令无效。", "指令無效。");
                case "지원하지 않는 언어입니다.":
                    return Pick("This language is not supported.", "この言語には対応していません。", "不支持此语言。", "不支援此語言。");
                case "언어 설정은 이번 실행에만 적용됩니다.":
                    return Pick("The language preference could not be saved. It will apply only to this session.", "言語設定を保存できませんでした。今回の起動中のみ適用されます。", "无法保存语言设置。此设置仅在本次运行期间生效。", "無法儲存語言設定。此設定僅在本次執行期間有效。");
                case "지원하지 않는 행성입니다.":
                    return Pick("This planet is not supported.", "この惑星には対応していません。", "不支持此星球。", "不支援此星球。");
                case "행성 설정은 이번 실행에만 적용됩니다.":
                    return Pick("The planet preference could not be saved. It will apply only to this session.", "惑星の設定を保存できませんでした。今回の起動中のみ適用されます。", "无法保存星球设置。此设置仅在本次运行期间生效。", "無法儲存星球設定。此設定僅在本次執行期間有效。");
                case "불투명도는 12~100 사이의 정수로 입력하세요.":
                    return Pick("Enter a whole number between 12 and 100 for opacity.", "不透明度は 12～100 の整数で指定してください。", "请输入 12 至 100 的整数作为不透明度。", "請輸入 12 到 100 之間的整數作為不透明度。");
                case "먼저 도면을 보내세요.":
                    return Pick("Send a plan first.", "先に図面を送信してください。", "请先发送图纸。", "請先傳送圖紙。");
                case "지원하지 않는 명령입니다.":
                    return Pick("Unsupported command.", "このコマンドには対応していません。", "不支持此命令。", "不支援此指令。");
                case "지원하지 않는 요청입니다.":
                    return Pick("Unsupported request.", "このリクエストには対応していません。", "不支持此请求。", "不支援此要求。");
                case "20MB 이하의 PNG 도면이 필요합니다.":
                    return Pick("Use a PNG plan no larger than 20 MB.", "20 MB 以下の PNG 形式の図面を使用してください。", "请使用不超过 20 MB 的 PNG 图纸。", "請使用不超過 20 MB 的 PNG 圖紙。");
                case "PNG 도면의 가로와 세로는 각각 1~4096픽셀이어야 합니다.":
                    return Pick("PNG width and height must each be 1–4096 pixels.", "PNG の幅と高さはそれぞれ 1～4096 ピクセルにしてください。", "PNG 的宽度和高度必须分别为 1 至 4096 像素。", "PNG 圖紙的寬度和高度都必須介於 1 到 4096 像素之間。");
                case "PNG 도면의 크기가 올바르지 않습니다.":
                    return Pick("Invalid PNG dimensions.", "PNG のサイズが正しくありません。", "PNG 尺寸无效。", "PNG 圖紙的尺寸無效。");
                case "지도 정보가 없습니다.":
                    return Pick("Map data is missing.", "マップデータがありません。", "缺少地图数据。", "缺少地圖資料。");
                case "격자 크기가 잘못되었습니다.":
                    return Pick("Invalid grid dimensions.", "グリッドのサイズが正しくありません。", "网格尺寸无效。", "網格尺寸無效。");
                case "층 번호가 잘못되었습니다.":
                    return Pick("Invalid level number.", "階層の番号が正しくありません。", "层数无效。", "地形層數無效。");
                case "격자 수치를 다시 확인하세요.":
                    return Pick("Check the grid measurements.", "グリッドの数値を確認してください。", "请检查网格参数。", "請再次確認網格數值。");
                case "기준점이 화면 밖에 있습니다.":
                    return Pick("The reference point is outside the screen.", "基準点が画面の外にあります。", "基准点位于屏幕外。", "基準點在螢幕範圍外。");
                case "기준 이미지의 픽셀 크기를 확인하세요.":
                    return Pick("Check the reference image dimensions in pixels.", "基準画像のピクセル数を確認してください。", "请检查参考图像的像素尺寸。", "請確認參考圖片的像素尺寸。");
                case "원근 보정 범위를 벗어났습니다. 격자를 다시 맞춰 주세요.":
                    return Pick("Perspective correction is out of range. Realign the grid.", "遠近補正の範囲を超えました。グリッドを合わせ直してください。", "超出透视校正范围。请重新对齐网格。", "超出透視校正範圍。請重新對齊網格。");
                case "도면 크기가 범위를 벗어났습니다. 다시 맞춰 주세요.":
                    return Pick("The overlay size is out of range. Realign the overlay.", "図面のサイズが範囲外です。合わせ直してください。", "图纸尺寸超出范围。请重新对齐。", "圖紙尺寸超出範圍。請重新對齊圖紙。");
                case "도면 위치를 초기화한 뒤 다시 맞춰 주세요.":
                    return Pick("Reset the overlay position and align it again.", "図面の位置をリセットしてから合わせ直してください。", "请重置图纸位置，然后重新对齐。", "請先重設圖紙位置，再重新對齊。");
                case "도면의 가로와 세로 방향을 다시 맞춰 주세요.":
                    return Pick("Realign the horizontal and vertical axes of the overlay.", "図面の横軸と縦軸を合わせ直してください。", "请重新对齐图纸的横轴和纵轴。", "請重新對齊圖紙的水平軸和垂直軸。");
                case "도면이 화면을 벗어났습니다. 지도 기준점을 화면 안으로 옮겨 주세요.":
                    return Pick("The overlay is off screen. Move the map reference point back on screen.", "図面が画面外にあります。マップの基準点を画面内に移動してください。", "图纸已超出屏幕范围。请将地图基准点移回屏幕内。", "圖紙已移出螢幕。請將地圖基準點移回螢幕內。");
                case "먼저 게임 창 미리보기나 배경 이미지에서 격자를 맞춘 뒤 도면을 띄우세요.":
                    return Pick("Align the grid in the game window preview or on a background image, then show the overlay.", "ゲームの画面プレビューか背景画像でグリッドを合わせてから、図面を表示してください。", "请先在游戏窗口预览或背景图片中对齐网格，再显示图纸。", "請先在遊戲視窗預覽或背景圖片上對齊網格，再顯示圖紙。");
                case "도면을 우클릭해 고정하고 게임 창을 선택한 뒤 Ctrl+Alt+G를 다시 누르세요.":
                    return Pick("Right-click the overlay to lock it. Select the game window and press Ctrl+Alt+G again.", "図面を右クリックして固定し、ゲームウィンドウを選んで再度 Ctrl+Alt+G を押してください。", "右键单击图纸将其锁定，选择游戏窗口，然后再次按 Ctrl+Alt+G。", "請在圖紙上按一下滑鼠右鍵將其鎖定，選取遊戲視窗後再按一次 Ctrl+Alt+G。");
                case "창 크기를 읽을 수 없습니다. 게임을 창 모드로 열고 다시 시도하세요.":
                    return Pick("Could not read the window size. Switch to windowed mode and try again.", "ウィンドウのサイズを取得できません。ゲームをウィンドウモードにして再試行してください。", "无法读取窗口尺寸。请切换到窗口模式后重试。", "無法讀取視窗大小。請將遊戲切換至視窗模式後再試一次。");
                case "선택한 창과 기준 이미지의 비율이 다릅니다. 현재 게임 창에서 격자를 다시 맞추세요.":
                    return Pick("The selected window and reference image have different aspect ratios. Realign the grid in the current game window.", "選択したウィンドウと基準画像の縦横比が異なります。現在のゲームウィンドウでグリッドを合わせ直してください。", "所选窗口与参考图像的宽高比不同。请在当前游戏窗口中重新对齐网格。", "所選視窗與參考圖片的長寬比不同。請在目前的遊戲視窗中重新對齊網格。");
                case "게임 창의 격자가 너무 작거나 기울어졌습니다. 확대 후 다시 맞추세요.":
                    return Pick("The game grid is too small or too tilted. Zoom in and realign it.", "ゲームのグリッドが小さすぎるか、傾きが大きすぎます。拡大して合わせ直してください。", "游戏网格过小或倾斜度过大。请放大后重新对齐。", "遊戲視窗中的網格太小或過於傾斜。請放大後重新對齊。");
                case "도면을 표시하지 못했습니다. 도면 위치를 초기화해 주세요.":
                    return Pick("Could not show the overlay. Reset its position.", "図面を表示できません。位置をリセットしてください。", "无法显示图纸。请重置其位置。", "無法顯示圖紙。請重設圖紙位置。");
                default: return korean;
            }
        }

#if TEST_HOST
        const bool Keys = false;
#else
        Forms.NotifyIcon tray;
        Forms.ContextMenuStrip menu;
        IntPtr hwnd;
        bool hideKey, lockKey;
        bool Keys { get { return hideKey && lockKey; } }
#endif

        [STAThread]
        public static int Main()
        {
            try
            {
                Preference("language.txt", ref language, KnownLanguage, false);
                Preference("planet.txt", ref planet, KnownPlanet, false);
                if (!Preference("updates.txt", ref updates, KnownUpdates, false)) updates = "off";
                var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
                new WebHost().Run(app);
                return 0;
            }
            catch (Exception ex)
            {
#if TEST_HOST
                Console.Error.WriteLine(ex);
#else
                MessageBox.Show(L("웹 도우미를 시작할 수 없습니다.") + "\n" + L(ex.Message),
                    L("쁘띠 맵 오버레이"), MessageBoxButton.OK, MessageBoxImage.Error);
#endif
                return 1;
            }
        }

        void LocalizeOverlay()
        {
            glass.Title = L("쁘띠 맵 오버레이");
            glass.CanvasView.EditingHint = L(Sheet.DefaultEditingHint);
            glass.CanvasView.HintCulture = CultureInfo.GetCultureInfo(language);
            glass.CanvasView.Redraw(false);
        }

        void Run(Application app)
        {
            const string marker = "const CONNECTED = false;";
            string html;
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Web.html"))
            {
                if (stream == null) throw new InvalidDataException("웹 화면이 없습니다.");
                using (var reader = new StreamReader(stream, Encoding.UTF8))
                    html = reader.ReadToEnd();
            }
            if (!html.Contains(marker)) throw new InvalidDataException("웹 화면의 연결 설정을 찾지 못했습니다.");
            template = html.Replace(marker, "const CONNECTED = true;");
            LocalizeOverlay();
            glass.OnLock = delegate { SetLocked(true); };
            glass.OnHide = Hide;
            // A browser tab may be closed and reopened without losing alignment.
            // Only a tray exit, explicit quit or Windows shutdown ends the host.
            app.SessionEnding += delegate { glass.Exiting = true; };
            using (bridge = new LocalBridge(LocalizedPage(), Handle))
            {
#if TEST_HOST
                // The QA host still exercises real Show/Hide and layout, but
                // remains transparent and non-interactive on the user's desk.
                glass.Opacity=0;
                glass.IsHitTestVisible=false;
                glass.ShowActivated=false;
                glass.Topmost=false;
                glass.Focusable=false;
                glass.SetEditing(false);
                Console.WriteLine(bridge.Url);
                Console.Out.Flush();
                app.Run();
#else
                try
                {
                    SetUpTray();
                    OpenPage();
                    app.Run();
                }
                finally
                {
                    if (hideKey) Native.UnregisterHotKey(hwnd, 101);
                    if (lockKey) Native.UnregisterHotKey(hwnd, 102);
                    if (gridKey) Native.UnregisterHotKey(hwnd, 103);
                    if (tray != null) { tray.Visible = false; tray.Dispose(); }
                    if (menu != null) menu.Dispose();
                }
#endif
            }
        }

#if !TEST_HOST
        void OpenPage()
        {
            try
            {
                using (Process.Start(new ProcessStartInfo(bridge.Url) { UseShellExecute = true })) { }
            }
            catch (Exception)
            {
                MessageBox.Show(L("기본 브라우저를 열지 못했습니다. 이 PC의 브라우저에서 아래 주소를 여세요.") + "\n\n" +
                    bridge.Url + "\n\n" + L("Ctrl+C로 안내문을 복사할 수 있습니다."), L("쁘띠 맵 오버레이"));
            }
        }

        void SetUpTray()
        {
            hwnd = new WindowInteropHelper(glass).EnsureHandle();
            HwndSource.FromHwnd(hwnd).AddHook(Hotkey);
            hideKey = Native.RegisterHotKey(hwnd, 101, 0x4003, 0x48); // Ctrl+Alt+H, no repeat
            lockKey = Native.RegisterHotKey(hwnd, 102, 0x4003, 0x4c); // Ctrl+Alt+L, no repeat
            gridKey = Native.RegisterHotKey(hwnd, 103, 0x4003, 0x47); // Ctrl+Alt+G, one-shot alignment
            menu = new Forms.ContextMenuStrip();
            var open = menu.Items.Add("", null, delegate { OpenPage(); });
            var visibility = menu.Items.Add("", null, delegate { ToggleVisible(); });
            var editing = menu.Items.Add("", null, delegate { SetLocked(!locked); });
            menu.Items.Add(new Forms.ToolStripSeparator());
            var exit = menu.Items.Add("", null, delegate { Quit(); });
            menu.Opening += delegate
            {
                open.Text = L("웹 화면 열기");
                exit.Text = L("도우미 종료");
                visibility.Text = L(glass.IsVisible ? "도면 숨기기" : "도면 표시");
                editing.Text = L(locked ? "위치 다시 맞추기" : "고정하고 클릭 통과");
                visibility.Enabled = editing.Enabled = glass.CanvasView.Plan != null;
            };
            tray = new Forms.NotifyIcon
            {
                Icon = System.Drawing.SystemIcons.Application,
                Text = L("쁘띠 맵 오버레이 · 두 번 클릭해 웹 화면 열기"),
                ContextMenuStrip = menu,
                Visible = true
            };
            tray.DoubleClick += delegate { OpenPage(); };
        }

        IntPtr Hotkey(IntPtr handle, int message, IntPtr id, IntPtr param, ref bool handled)
        {
            if (message == 0x0312 && !quitting)
            {
                if (glass.CanvasView.Plan != null && id.ToInt32() == 101) { ToggleVisible(); handled = true; }
                if (glass.CanvasView.Plan != null && id.ToInt32() == 102) { SetLocked(!locked); handled = true; }
                if (id.ToInt32() == 103) { AlignForeground(); handled = true; }
            }
            return IntPtr.Zero;
        }

        void ToggleVisible()
        {
            if (glass.IsVisible) Hide();
            else Show();
        }
#endif

        // LocalBridge accepts requests on worker threads. All WPF state and
        // image decoding are serialized on the application's STA dispatcher.
        string Handle(string action, byte[] body, string tab)
        {
            try
            {
                return glass.Dispatcher.Invoke(new Func<string>(delegate
                {
                    try { return Respond(action, body ?? new byte[0], tab); }
                    catch (InvalidDataException ex) { return Error(ex.Message); }
                    catch (Exception) { return Error("도면을 표시하지 못했습니다. 크기를 줄여 다시 보내세요."); }
                }));
            }
            catch (OperationCanceledException) { return Error("도우미가 종료되었습니다."); }
            catch (InvalidOperationException) { return Error("도우미가 종료되었습니다."); }
        }

        static string Error(string message) { return new JavaScriptSerializer().Serialize(new { error = L(message) }); }

        // Each page load has a fresh identity. Only an explicit Show action
        // may take over the overlay. Check on the dispatcher so an in-flight
        // PNG from a previous tab cannot overwrite the current sheet.
        string owner;
        string Respond(string action, byte[] body, string tab)
        {
            if (quitting) return Error("도우미가 종료 중입니다.");
            string command = action == "cmd" ? Encoding.ASCII.GetString(body) : "";
            if (command == "claim")
            {
                Guid id;
                if (!Guid.TryParseExact(tab, "D", out id)) return Error("올바르지 않은 명령입니다.");
                owner = tab;
            }
            else if (action != "state")
            {
                // Preferences may be set before any sheet is displayed. While
                // a tab owns the sheet, only it may change the host defaults.
                bool idleCommand = command == "quit" || command.StartsWith("lang ", StringComparison.Ordinal)
                                                   || command.StartsWith("planet ", StringComparison.Ordinal)
                                                   || command == "updates on" || command == "updates off";
                if (owner == null ? !idleCommand : owner != tab)
                    return json.Serialize(new { detached = true });
            }
            switch (action)
            {
                case "state":
                    if (body.Length != 0) return Error("상태 확인 요청이 올바르지 않습니다.");
                    break;
                case "frame":
                    LoadFrame(body);
                    break;
                case "labels":
                    SetLabels(body);
                    break;
                case "cmd":
                    if (body.Length == 0 || body.Length > 240) return Error("올바르지 않은 명령입니다.");
                    foreach (byte b in body) if (b < 32 || b > 126) return Error("올바르지 않은 명령입니다.");
                    if (command == "claim") break;
                    if (command == "release") { owner = null; break; }
                    if (command == "quit") Quit();
                    else if (command == "hide") Hide();
                    else if (command.StartsWith("lang ", StringComparison.Ordinal))
                    {
                        string code = command.Substring(5);
                        if (!KnownLanguage(code)) return Error("지원하지 않는 언어입니다.");
                        language = code;
                        bridge.SetPage(LocalizedPage());
                        LocalizeOverlay();
#if !TEST_HOST
                        tray.Text = L("쁘띠 맵 오버레이 · 두 번 클릭해 웹 화면 열기");
#endif
                        if (!Preference("language.txt", ref language, KnownLanguage, true)) return Error("언어 설정은 이번 실행에만 적용됩니다.");
                    }
                    else if (command.StartsWith("planet ", StringComparison.Ordinal))
                    {
                        string code = command.Substring(7);
                        if (!KnownPlanet(code)) return Error("지원하지 않는 행성입니다.");
                        planet = code;
                        bridge.SetPage(LocalizedPage());
                        if (!Preference("planet.txt", ref planet, KnownPlanet, true)) return Error("행성 설정은 이번 실행에만 적용됩니다.");
                    }
                    else if (command == "updates on" || command == "updates off")
                    {
                        string code = command.Substring(8);
                        if (!Preference("updates.txt", ref code, KnownUpdates, true))
                            return Error("Unable to save the update preference.");
                        updates = code;
                        bridge.SetPage(LocalizedPage());
                    }
                    else if (command.StartsWith("alpha ", StringComparison.Ordinal))
                    {
                        int percent;
                        if (!int.TryParse(command.Substring(6), NumberStyles.None, CultureInfo.InvariantCulture, out percent)
                            || percent < 12 || percent > 100) return Error("불투명도는 12~100 사이의 정수로 입력하세요.");
                        alpha = percent;
                        glass.CanvasView.Alpha = alpha / 100.0;
                        glass.CanvasView.Redraw(false);
                    }
                    else if (glass.CanvasView.Plan == null) return Error("먼저 도면을 보내세요.");
                    else if (command == "show") Show();
                    else if (command == "edit") SetLocked(false);
                    else if (command == "lock") SetLocked(true);
                    else if (command == "reset" || command == "fit")
                    {
                        ClearCalibration();
                        glass.Reset(WorkArea());
                        if(command=="reset") SetLocked(false);
                    }
                    else if (GridCommand(command)) { }
                    else return Error("지원하지 않는 명령입니다.");
                    break;
                default:
                    return Error("지원하지 않는 요청입니다.");
            }
            return json.Serialize(new
            {
                otherTab = owner != null && owner != tab,
                visible = glass.IsVisible,
                locked = locked,
                hasMap = glass.CanvasView.Plan != null,
                alpha = alpha,
                keys = Keys,
                gridKey = gridKey,
                aligned = target.HasValue,
                adjusted = adjustment.HasValue,
                outOfView = glass.CanvasView.Visibility==Visibility.Hidden,
                language = language,
                planet = planet,
                alignError = L(alignError),
                metrics = Metrics()
            });
        }

        static int BigEndian(byte[] data, int start)
        {
            return data[start] << 24 | data[start + 1] << 16 | data[start + 2] << 8 | data[start + 3];
        }

        void LoadFrame(byte[] data)
        {
            // Validate the PNG signature and IHDR before allocating any decoded
            // pixels. Decode with the PNG codec only and retain no file handles.
            if (data.Length < 33 || data.Length > 20 * 1024 * 1024 ||
                BigEndian(data, 0) != unchecked((int)0x89504E47) || BigEndian(data, 4) != 0x0D0A1A0A ||
                BigEndian(data, 8) != 13 || BigEndian(data, 12) != 0x49484452)
                throw new InvalidDataException("20MB 이하의 PNG 도면이 필요합니다.");
            int w = BigEndian(data, 16), h = BigEndian(data, 20);
            if (w < 1 || w > 4096 || h < 1 || h > 4096)
                throw new InvalidDataException("PNG 도면의 가로와 세로는 각각 1~4096픽셀이어야 합니다.");

            var plan = new Plan { Width = w, Height = h, PixelWidth = w, PixelHeight = h, Mode = Display.Overview, Grid = false, Numbers = false };
            plan.Area = plan.Whole;
            using (var stream = new MemoryStream(data, false))
            {
                var decoder = new PngBitmapDecoder(stream, BitmapCreateOptions.IgnoreColorProfile, BitmapCacheOption.OnDemand);
                var source = decoder.Frames[0];
                if (source.PixelWidth != w || source.PixelHeight != h)
                    throw new InvalidDataException("PNG 도면의 크기가 올바르지 않습니다.");
                var frame = new FormatConvertedBitmap(source, PixelFormats.Pbgra32, null, 0);
                plan.Pixels = new int[w * h];
                frame.CopyPixels(plan.Pixels, 4 * w, 0);
            }
            var prior = glass.CanvasView.Plan;
            glass.CanvasView.Plan = plan;
            glass.CanvasView.GridOverlay=false;
            glass.CanvasView.GridLabels=null;
            glass.CanvasView.GridColumns=glass.CanvasView.GridRows=0;
            if (glass.Quad != null && (prior == null || prior.Width * h != prior.Height * w))
            {
                ForgetAdjustment();
                UpdateEditing();
                glass.Reset(WorkArea());
            }
            glass.CanvasView.Redraw(true);
        }

        Rect WorkArea(bool fullScreenBounds=false)
        {
            var fallback=fullScreenBounds ? new Rect(0,0,SystemParameters.PrimaryScreenWidth,SystemParameters.PrimaryScreenHeight) : SystemParameters.WorkArea;
            if (!glass.IsLoaded) return fallback;
            var source = PresentationSource.FromVisual(glass);
            if (source == null || source.CompositionTarget == null) return fallback;
            var monitor=Forms.Screen.FromHandle(new WindowInteropHelper(glass).Handle);
            var work = fullScreenBounds ? monitor.Bounds : monitor.WorkingArea;
            var matrix = source.CompositionTarget.TransformFromDevice;
            return new Rect(matrix.Transform(new Point(work.Left, work.Top)),
                            matrix.Transform(new Point(work.Right, work.Bottom)));
        }

        void Show()
        {
            if (glass.CanvasView.Plan == null) return;
            if (glass.Quad == null) glass.Reset(WorkArea());
            if(locked) ResumeFollowing();
            if (!glass.IsVisible) glass.Show();
            UpdateEditing();
        }

        void UpdateEditing()
        {
#if TEST_HOST
            // Keep WS_EX_TRANSPARENT and WS_EX_NOACTIVATE even in edit mode.
            glass.SetEditing(false);
            glass.CanvasView.Editing=!locked;
#else
            glass.SetEditing(!locked);
#endif
        }

        void SetLocked(bool value)
        {
            if (glass.CanvasView.Plan == null) return;
            if(value && !locked) RememberAdjustment();
            if(!value && glass.CanvasView.Visibility==Visibility.Hidden){
                glass.CanvasView.Visibility=Visibility.Visible;
                deferred=true;
            }
            locked = value;
            Show();
        }

        void Hide()
        {
            if (glass.IsVisible) glass.Hide();
        }

        void Quit()
        {
            if (quitting) return;
            quitting = true;
            Hide();
            // Return the JSON response to the local browser before disposing
            // the loopback listener and closing the dispatcher.
            var timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(250) };
            timer.Tick += delegate
            {
                timer.Stop();
                glass.Exiting = true;
                Application.Current.Shutdown();
            };
            timer.Start();
        }
    }
}
