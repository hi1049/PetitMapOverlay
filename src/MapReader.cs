using System;
using System.Globalization;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using JsonObject = System.Collections.Generic.Dictionary<string, object>;

namespace PetitOverlay
{
    // Terrain-only reader for PetitMaker v3 maps and v1–3 planets. Reference:
    // github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/io/save
    // Map coordinates are row-major from the top left. Region A1 starts at
    // (OriginX, OriginY) on the object grid. Terrain cell (x, y) is centered
    // on that grid's intersection, half a cell above and left of an object.
    internal sealed class TerrainMap
    {
        public int Width, Height;
        public int OriginX, OriginY, Columns, Rows;
        public string TemplateId;
        public bool ZonesKnown;
        public int[] Levels, BaseLevels, Corners;
        public bool[] Water, PatchOnly, Fixed;
        // Plaza bounds in object-grid coordinates; width 0 means no plaza.
        // Fixed marks the object cells inside it, using their centers.
        public double PlazaX, PlazaY, PlazaWidth, PlazaHeight;

        // Levels are displayed 1..10. A zero indicates sea or a shore boundary
        // known from a custom planet's zones. For built-ins the export omits
        // the shoreline: an empty cell can be flat ground or sea.
        // BaseLevels equals Levels except on a decorative patch, where only
        // BaseLevels is solid ground and Levels is the visible corner height.
        // Each corner is a nibble, low to high: TL, TR, BL, BR. Values:
        // 0 square, 1 fan, 2 NW, 3 NE, 4 SW, 5 SE triangles, 6 empty.
        private const int MaxBytes = 32 * 1024 * 1024;
        private const int Chunk = 16;
        private const int MaxSide = Chunk * 16;
        private static readonly Regex Terrain = new Regex(
            @"\At([012]):([0-9])(?::([SF1234TE]{4})?)?(?::(P)(?::B([0-9]))?)?\z",
            RegexOptions.CultureInvariant);

        public static TerrainMap Load(string path)
        {
            string json;
            using (FileStream stream = File.OpenRead(path))
            {
                if (stream.Length < 2 || stream.Length > MaxBytes)
                    throw new InvalidDataException("비어 있거나 32MB를 넘는 파일입니다. 편집 기록을 제외하고 다시 내보내세요.");
                using (var reader = new StreamReader(stream, new UTF8Encoding(false, true), true))
                    json = reader.ReadToEnd();
            }

            JsonObject save;
            try
            {
                var parser = new JavaScriptSerializer { MaxJsonLength = MaxBytes, RecursionLimit = 64 };
                save = parser.DeserializeObject(json) as JsonObject;
            }
            catch (ArgumentException e) { throw BadJson(e); }
            catch (InvalidOperationException e) { throw BadJson(e); }
            catch (FormatException e) { throw BadJson(e); }

            bool planetFile = object.Equals(Get(save, "format"), "petitmaker.planet");
            object version = Get(save, "version");
            if (!object.Equals(version, 3) && !(planetFile && (object.Equals(version, 1) || object.Equals(version, 2))))
                throw new InvalidDataException("쁘띠 메이커에서 지도를 열고 Save and share → Keep working으로 v3 JSON을 내보내세요.");
            var template = Get(save, "template") as JsonObject;
            JsonObject source = planetFile ? template : save;
            var map = new TerrainMap();
            map.TemplateId = Get(planetFile ? template : save, planetFile ? "id" : "templateId") as string;
            if (map.TemplateId == "hexia" || map.TemplateId == "tafa")
            {
                // Built-in dimensions and grid offsets are not in a JSON save.
                map.Width = 169;
                map.Height = 140;
                map.OriginX = -15;
                map.OriginY = -23;
                map.Columns = 13;
                map.Rows = 12;
                map.PlazaX = 79;
                map.PlazaY = 64;
                map.PlazaWidth = 20;
                map.PlazaHeight = 27;
                template = null;
            }
            else
            {
                if (string.IsNullOrEmpty(map.TemplateId) || template == null ||
                    !object.Equals(Get(template, "id"), map.TemplateId))
                    throw new InvalidDataException("행성 정보가 없는 파일입니다. 설계도 대신 전체 지도 JSON을 선택하세요.");
                map.ReadSize(template);
                map.ReadPlaza(template);
            }

            int area = map.Width * map.Height;
            map.Levels = new int[area];
            map.BaseLevels = new int[area];
            map.Corners = new int[area];
            map.Water = new bool[area];
            map.PatchOnly = new bool[area];
            map.Fixed = new bool[area];
            for (int y = 0; y < map.Height; y++)
                if (y + .5 >= map.PlazaY && y + .5 < map.PlazaY + map.PlazaHeight)
                    for (int x = 0; x < map.Width; x++)
                        map.Fixed[y * map.Width + x] = x + .5 >= map.PlazaX && x + .5 < map.PlazaX + map.PlazaWidth;
            for (int i = 0; i < area; i++) map.BaseLevels[i] = map.Levels[i] = 1;
            if (template != null && template.ContainsKey("zones"))
            {
                map.ReadRuns(Get(template, "zones") as string, map.ReadZone);
                map.ZonesKnown = true;
            }
            // The embedded template in a map describes its original terrain.
            // Only a stand-alone planet file uses those cells as the design.
            if (planetFile && !source.ContainsKey("cells") &&
                (template != null || source.ContainsKey("terrain") || source.ContainsKey("water")))
            {
                map.ReadLegacyPlanet(source);
                return map;
            }
            map.ReadRuns(Get(source, "cells") as string, map.ReadCells);
            return map;
        }

        private void ReadLegacyPlanet(JsonObject source)
        {
            if (!source.ContainsKey("terrain") && !source.ContainsKey("water")) return;
            // Both beach and grass have level 1. Only grass receives the
            // old terrain and water planes, even if other zones have values.
            bool[] grass = null;
            if (source.ContainsKey("zones"))
            {
                grass = new bool[Levels.Length];
                ReadRuns(Get(source, "zones") as string, (zone, from, to) =>
                {
                    if (zone == "2") for (int i = from; i < to; i++) grass[i] = true;
                });
            }
            foreach (string key in new[] { "terrain", "water" })
            {
                if (!source.ContainsKey(key)) continue;
                bool water = key == "water";
                ReadRuns(Get(source, key) as string, (token, from, to) =>
                {
                    int value;
                    if (token.Length > 3 || !int.TryParse(token, NumberStyles.None, CultureInfo.InvariantCulture, out value)
                        || value > (water ? 1 : 9))
                        throw new InvalidDataException("행성의 지형 높이 또는 물 값이 올바르지 않습니다.");
                    if (value == 0) return;
                    for (int i = from; i < to; i++)
                    {
                        if (grass != null && !grass[i]) continue;
                        if (water) Water[i] = true;
                        else Levels[i] = BaseLevels[i] = value + 1;
                    }
                });
            }
        }

        private static object Get(JsonObject obj, string key)
        {
            object value;
            return obj != null && obj.TryGetValue(key, out value) ? value : null;
        }

        private static InvalidDataException BadJson(Exception e)
        {
            return new InvalidDataException("JSON을 읽을 수 없습니다. 쁘띠 메이커에서 내보낸 원본 지도 파일을 선택하세요.", e);
        }

        private static int Number(JsonObject obj, string key, int min, int max)
        {
            object value = Get(obj, key);
            if (!(value is int) || (int)value < min || (int)value > max)
                throw new InvalidDataException("행성 크기 또는 구역 좌표가 올바르지 않습니다.");
            return (int)value;
        }

        private void ReadSize(JsonObject template)
        {
            Width = Number(template, "width", 1, MaxSide);
            Height = Number(template, "height", 1, MaxSide);
            var grid = Get(template, "chunkGrid") as JsonObject;
            if (grid == null)
            {
                Columns = (Width + Chunk - 1) / Chunk;
                Rows = (Height + Chunk - 1) / Chunk;
                return;
            }
            var origin = Get(grid, "origin") as JsonObject;
            OriginX = Number(origin, "x", -MaxSide, MaxSide);
            OriginY = Number(origin, "y", -MaxSide, MaxSide);
            Columns = Number(grid, "columns", 1, 16);
            Rows = Number(grid, "rows", 1, 16);
        }

        private static double Position(object value)
        {
            if (value is int || value is decimal || value is double)
            {
                double n = Convert.ToDouble(value, CultureInfo.InvariantCulture);
                if (n >= 0 && n <= MaxSide && n * 2 == Math.Floor(n * 2)) return n;
            }
            throw new InvalidDataException("광장 좌표가 올바르지 않습니다.");
        }

        private void ReadPlaza(JsonObject template)
        {
            var plaza = Get(template, "plaza") as JsonObject;
            var landmarks = Get(template, "landmarks") as System.Collections.IList;
            if (landmarks != null)
            {
                foreach (object item in landmarks)
                    if (object.Equals(Get(item as JsonObject, "id"), "__plaza__"))
                    {
                        plaza = (JsonObject)item;
                        break;
                    }
            }
            if (plaza == null) return;
            PlazaX = Position(Get(plaza, "x"));
            PlazaY = Position(Get(plaza, "y"));
            PlazaWidth = Number(plaza, "width", 1, Width);
            PlazaHeight = Number(plaza, "height", 1, Height);
            if (PlazaX + PlazaWidth > Width || PlazaY + PlazaHeight > Height)
                throw new InvalidDataException("광장 위치가 지도 범위를 벗어났습니다.");
        }

        // Validate counts before expansion. A malformed run cannot grow the
        // arrays, and there is no per-cell string list for large inputs.
        private void ReadRuns(string text, Action<string, int, int> apply)
        {
            int area = Levels.Length;
            if (string.IsNullOrEmpty(text) || text.Length > area * 32)
                throw new InvalidDataException("지형 정보가 없거나 길이가 잘못되었습니다.");
            int pos = 0, index = 0;
            while (pos < text.Length)
            {
                int end = text.IndexOf(',', pos);
                if (end < 0) end = text.Length;
                if (end == pos || end - pos > 32 || end == text.Length - 1)
                    throw new InvalidDataException("지형 데이터에 빈 칸이나 잘못된 값이 있습니다.");
                int star = text.IndexOf('*', pos, end - pos);
                int count = 1;
                if (star >= 0)
                {
                    if (!int.TryParse(text.Substring(pos, star - pos), NumberStyles.None,
                                      CultureInfo.InvariantCulture, out count) || count < 1)
                        throw new InvalidDataException("지형의 반복 횟수가 올바르지 않습니다.");
                    pos = star + 1;
                }
                if (count > area - index)
                    throw new InvalidDataException("행성 크기보다 지형 칸이 많습니다.");
                apply(text.Substring(pos, end - pos), index, index + count);
                index += count;
                pos = end + 1;
            }
            if (index != area) throw new InvalidDataException("행성 크기보다 지형 칸이 적습니다.");
        }

        private void ReadZone(string zone, int start, int end)
        {
            if (zone == "1" || zone == "2") return;
            if (zone != "0" && zone != "4")
                throw new InvalidDataException("알 수 없는 행성 바탕 데이터입니다.");
            for (int i = start; i < end; i++) Levels[i] = BaseLevels[i] = 0;
        }

        private void ReadCells(string token, int start, int end)
        {
            if (token == "_") return;
            Match m = Terrain.Match(token);
            if (!m.Success)
                throw new InvalidDataException("지원되지 않는 지형 값이 있습니다. 최신 쁘띠 메이커에서 다시 내보내세요.");
            bool water = m.Groups[1].Value == "2";
            int level = m.Groups[2].Value[0] - '0' + 1;
            int corners = 0;
            string cuts = m.Groups[3].Value;
            for (int c = 0; c < cuts.Length; c++)
            {
                int value = cuts[c] == 'T' ? 2 : "SF1234E".IndexOf(cuts[c]);
                corners |= value << (4 * c);
            }
            bool patch = m.Groups[4].Success;
            int support = level;
            if (patch)
                support = m.Groups[5].Success ? m.Groups[5].Value[0] - '0' + 1 : Math.Max(1, level - 1);
            for (int i = start; i < end; i++)
            {
                Levels[i] = level;
                BaseLevels[i] = support;
                Water[i] = water;
                Corners[i] = corners;
                PatchOnly[i] = patch;
            }
        }
    }
}
