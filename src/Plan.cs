using System;
using System.IO;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace PetitOverlay
{
    enum Display { Overview, Land, Water }

    // All document coordinates are terrain cell boundaries or image pixel boundaries.
    sealed class Plan
    {
        public TerrainMap Map;
        public BitmapSource Preview;
        public int Width, Height, Highest = 1;
        public string Name;
        public Int32Rect Area;
        public Display Mode;
        public int Level = 2;
        public bool Grid = true, Numbers = true;
        public int[] Pixels;
        public int PixelWidth, PixelHeight;
        public int Marked;
        public bool IsImage { get { return Map == null; } }
        public Int32Rect Whole { get { return new Int32Rect(0,0,Width,Height); } }
        static readonly uint[] Land = {0,0,0xFF50EB9E,0xFF15CBA0,0xFFFFDE6F,0xFFFFAC50,0xFFFF7F61,0xFFF974A1,0xFFD792FF,0xFFA59AFF,0xFF8884E8};

        public static Plan Load(string path)
        {
            var name=Path.GetFileName(path);
            string ext=Path.GetExtension(name).ToLowerInvariant();
            if (ext==".json" || ext==".planet") return FromMap(TerrainMap.Load(path), name);
            if (ext!=".png" && ext!=".jpg" && ext!=".jpeg") throw new InvalidDataException("지도 JSON 또는 PNG, JPG 파일을 선택하세요.");
            using (var stream=File.OpenRead(path))
            {
                if (stream.Length>96*1024*1024) throw new InvalidDataException("이미지 파일은 96 MB까지 열 수 있습니다.");
                var frame=BitmapFrame.Create(stream,BitmapCreateOptions.PreservePixelFormat,BitmapCacheOption.OnDemand);
                int w=frame.PixelWidth,h=frame.PixelHeight;
                if (w<1 || h<1 || w>32768 || h>32768 || (long)w*h>100000000) throw new InvalidDataException("이미지가 너무 큽니다. 지도 부분만 잘라서 열어 주세요.");
                BitmapSource s=frame;
                double scale=Math.Min(1.0,4096.0/Math.Max(w,h));
                if (scale<1) s=new TransformedBitmap(s,new ScaleTransform(scale,scale));
                s=new FormatConvertedBitmap(s,PixelFormats.Pbgra32,null,0);
                w=s.PixelWidth; h=s.PixelHeight;
                var img=new Plan{Width=w,Height=h,Name=name,Grid=false,Numbers=false};
                var pixels=new int[w*h];
                s.CopyPixels(pixels,4*w,0);
                img.Preview=Bitmap(pixels,w,h);
                img.Area=img.Whole;
                img.Update();
                return img;
            }
        }
        public static Plan FromMap(TerrainMap map,string name)
        {
            var doc=new Plan{Map=map,Name=name,Width=map.Width,Height=map.Height};
            foreach(int value in map.Levels) doc.Highest=Math.Max(doc.Highest,value);
            doc.Level=Math.Min(2,doc.Highest);
            doc.Area=doc.Whole;
            doc.Update();
            doc.Preview=Bitmap(doc.Pixels,doc.PixelWidth,doc.PixelHeight);
            return doc;
        }
        public static Plan Demo()
        {
            const int w=32,h=24,n=w*h;
            var m=new TerrainMap{Width=w,Height=h,Columns=2,Rows=2,Levels=new int[n],BaseLevels=new int[n],Corners=new int[n],PatchOnly=new bool[n],Water=new bool[n]};
            for(int y=0;y<h;y++) for(int x=0;x<w;x++)
            {
                int i=y*w+x;
                double d=Math.Pow((x-15.5)/13,2)+Math.Pow((y-11.5)/10,2);
                double ridge=Math.Pow((x-11.5)/7,2)+Math.Pow((y-9.0)/5.5,2);
                int elevation=d>1 ? 1 : ridge<.39 ? 4 : ridge<1 ? 3 : 2;
                m.Water[i]=(Math.Pow((x-21)/4.2,2)+Math.Pow((y-13)/3.8,2)<1) ||
                  (y>=13 && y<21 && Math.Abs(x-20-1.7*Math.Cos(y*.65))<1.25);
                m.Levels[i]=m.BaseLevels[i]=elevation;
            }
            for(int y=1;y<h-1;y++) for(int x=1;x<w-1;x++)
            {
                int i=y*w+x;
                for(int q=0;q<4;q++)
                {
                    int a=i+(q%2==0?-1:1),b=i+(q<2?-w:w);
                    if (m.Water[i]? !m.Water[a] && !m.Water[b] :
                        m.Levels[a]<m.Levels[i] && m.Levels[b]<m.Levels[i]) m.Corners[i]|=1<<(4*q);
                }
            }
            return FromMap(m,"연습용 지도  ·  언덕과 호수");
        }
        public static BitmapSource Bitmap(int[] data,int w,int h)
        {
            var b=BitmapSource.Create(w,h,96,96,PixelFormats.Pbgra32,null,data,w*4);
            b.Freeze(); return b;
        }
        public string District(int x,int y)
        {
            if (IsImage) return "이미지";
            int row=(int)Math.Floor((y-Map.OriginY)/16.0);
            int col=(int)Math.Floor((x-Map.OriginX)/16.0);
            return row>=0 && row<26 && col>=0 ? ((char)('A'+row)).ToString()+(col+1) : "구역";
        }
        public Int32Rect Snap(int x,int y,int size)
        {
            int left=Map.OriginX+size*(int)Math.Floor((x-Map.OriginX)/(double)size);
            int top=Map.OriginY+size*(int)Math.Floor((y-Map.OriginY)/(double)size);
            return Box(left,top,left+size-1,top+size-1);
        }
        public Int32Rect Box(int x,int y,int x2,int y2)
        {
            int x0=Math.Max(0,Math.Min(x,x2)), y0=Math.Max(0,Math.Min(y,y2));
            return new Int32Rect(x0,y0,Math.Min(Width-1,Math.Max(x,x2))-x0+1,Math.Min(Height-1,Math.Max(y,y2))-y0+1);
        }
        // A ground stroke acts on a terrain tile. Its centre lies at the
        // intersection of four object tiles. Protect partially covered tiles too.
        public bool IsFixed(int i)
        {
            if(Map.PlazaWidth<=0 || Map.PlazaHeight<=0) return false;
            int x=i%Width,y=i/Width;
            return x+.5>Map.PlazaX && x-.5<Map.PlazaX+Map.PlazaWidth &&
                   y+.5>Map.PlazaY && y-.5<Map.PlazaY+Map.PlazaHeight;
        }
        public bool ShowCell(int i)
        {
            if (Mode==Display.Water) return Map.Water[i] && Map.Levels[i]==Level;
            if (Mode==Display.Land) return !IsFixed(i) && Map.Levels[i]>=Level;
            return Map.Levels[i]>1 || Map.Water[i] || IsFixed(i);
        }
        public int Altitude(int i) { return Map.PatchOnly[i]?Map.BaseLevels[i]:Map.Levels[i]; }

        // Test the surviving part of one cell. Corner trims are quarter-cell masks.
        static bool Retain(int code,bool inner,double u,double v)
        {
            int col=u<.5?0:1,row=v<.5?0:1;
            double a=u*2-col,b=v*2-row;
            switch ((code>>(4*(2*row+col)))&15)
            {
                case 1:
                    a-=inner?col:1-col; b-=inner?row:1-row;
                    return a*a+b*b<=1;
                case 2: return a+b<=1;
                case 3: return a>=b;
                case 4: return b>=a;
                case 5: return a+b>=1;
                case 6: return false;
                default:return true;
            }
        }
        public void Update()
        {
            Marked=0;
            int w=Area.Width,h=Area.Height;
            if(IsImage)
            {
                PixelWidth=w; PixelHeight=h; Pixels=new int[w*h];
                Preview.CopyPixels(Area,Pixels,w*4,0); return;
            }
            int size=Math.Max(4,Math.Min(64,1500/Math.Max(w,h)));
            size-=size%2;
            PixelWidth=w*size; PixelHeight=h*size; Pixels=new int[PixelWidth*PixelHeight];
            for(int y=0;y<h;y++) for(int x=0;x<w;x++)
            {
                int i=(y+Area.Y)*Width+x+Area.X,lv=Map.Levels[i];
                if(!ShowCell(i)) continue;
                bool water=Map.Water[i],patch=Map.PatchOnly[i];
                if (!IsFixed(i) && (!patch || Mode==Display.Land && Level<=Map.BaseLevels[i])) Marked++;
                uint high=Mode==Display.Land?0xFF48F5A5u:water?0xFF37B5FFu:Land[lv];
                if(IsFixed(i)) high=0;
                uint low=0;
                int trim=Map.Corners[i];
                if(Mode==Display.Land)
                {
                    if (patch && Level<=Map.BaseLevels[i] || !patch && (Level<lv || water)) trim=0;
                    else if(patch) high=0xFFFFC85Cu;
                }
                else if (Mode==Display.Overview)
                {
                    if(patch) low=Land[Map.BaseLevels[i]];
                    else if(water) low=Land[lv];
                }
                for(int r=0;r<size;r++)
                {
                    int start=(size*y+r)*PixelWidth+x*size;
                    for(int c=0;c<size;c++)
                    {
                        bool keep=trim==0 || Retain(trim,patch,(c+.5)/size,(r+.5)/size);
                        Pixels[start+c]=unchecked((int)(keep?high:low));
                    }
                }
            }
            // Use the exact object footprint, including half-cell offsets,
            // for the grey registration mark. Never ask to build underneath.
            if(Mode==Display.Overview && Map.PlazaWidth>0 && Map.PlazaHeight>0)
            {
                int left=(int)Math.Round((Map.PlazaX+.5-Area.X)*size);
                int top=(int)Math.Round((Map.PlazaY+.5-Area.Y)*size);
                int right=Math.Min(PixelWidth,left+(int)(Map.PlazaWidth*size));
                int bottom=Math.Min(PixelHeight,top+(int)(Map.PlazaHeight*size));
                for(int y=Math.Max(0,top);y<bottom;y++)
                    for(int x=Math.Max(0,left);x<right;x++) Pixels[y*PixelWidth+x]=unchecked((int)0xFF99A8BEu);
            }
        }
    }
}
