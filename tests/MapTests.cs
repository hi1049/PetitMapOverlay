using System;
using System.IO;
using System.Linq;
using PetitOverlay;

// The optional argument is a folder of decompressed JSON files from
// https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/__tests__/fixtures/compat/2.3.568
internal static class MapTests
{
    private static void Check(bool condition, string name)
    {
        if (!condition) throw new Exception("Failed: " + name);
    }

    private static TerrainMap Read(string folder, string file, int width, int height,
                                   int raised, int water, int corners, int top)
    {
        TerrainMap map = TerrainMap.Load(Path.Combine(folder, file));
        Check(map.Width == width && map.Height == height, file + " size");
        Check(map.Levels.Length == width * height && map.Levels.Max() == top, file + " levels");
        Check(map.BaseLevels.Where((level, index) => level > 1 && !map.Water[index]).Count() == raised,
              file + " solid raised land");
        Check(map.Water.Count(x => x) == water, file + " water");
        Check(map.Corners.Count(x => x != 0) == corners, file + " corners");
        Console.WriteLine("PASS " + file);
        return map;
    }

    private static void Reject(string path, string contents)
    {
        File.WriteAllText(path, contents);
        try { TerrainMap.Load(path); }
        catch (InvalidDataException) { return; }
        throw new Exception("Accepted malformed input: " + contents);
    }

    private static void CheckSamples(string folder)
    {
        var h = Read(folder, "manual-terrain-cuts.json-full.json", 169, 140, 1917, 68, 2, 10);
        Check(h.TemplateId == "hexia" && h.OriginX == -15 && h.OriginY == -23 &&
              h.Columns == 13 && h.Rows == 12, "region grid");
        Check(h.Levels[42 * 169 + 84] == 4 && h.Corners[42 * 169 + 84] == 1, "top-left round cut");
        Check(h.Water[59 * 169 + 79] && h.Levels[59 * 169 + 79] == 2, "elevated water");
        Check(h.Fixed.Count(x => x) == 20 * 27 && h.Fixed[64 * 169 + 79], "plaza");

        var t = Read(folder, "tafa-original.json-min.json", 169, 140, 10761, 755, 1068, 9);
        int patch = 5 * 169 + 111;
        Check(t.PatchOnly.Count(x => x) == 373 && t.PatchOnly[patch] &&
              t.Levels[patch] == 4 && t.BaseLevels[patch] == 1 && t.Corners[patch] == 0x5666,
              "decorative patch and support");

        var c = Read(folder, "custom-drawn-designed.json-min.json", 96, 64, 630, 164, 0, 4);
        Check(c.ZonesKnown && c.Levels[0] == 0 && c.Columns == 6 && c.Rows == 4, "custom zones");
        Check(c.Water[9 * 96 + 46] && c.Levels[9 * 96 + 46] == 1, "water at ground level");
        Read(folder, "hexia-designed-13-r70.json-min.json", 169, 140, 7160, 1684, 0, 8);
        Read(folder, "everything.json-min.json", 169, 140, 10698, 1649, 2, 9);
        Read(folder, "hexia-empty.json-min.json", 169, 140, 588, 0, 0, 2);
        Read(folder, "tafa-maze-w3.json-min.json", 169, 140, 4438, 0, 0, 3);
        Console.WriteLine("PASS coordinate, patch and zone checks");
    }

    public static int Main(string[] args)
    {
        if (args.Length > 1)
        {
            Console.Error.WriteLine("Usage: MapTests.exe [fixture directory]");
            return 2;
        }
        if (args.Length == 1) CheckSamples(args[0]);

        string dir = Path.Combine(Path.GetTempPath(), "PetitOverlayTests-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        string temp = Path.Combine(dir, "invalid.json");
        try
        {
            Reject(temp, "{broken");
            Reject(temp, "[]");
            Reject(temp, @"{""format"":""petitmaker.planet"",""version"":1}");
            Reject(temp, @"{""version"":2,""templateId"":""hexia"",""cells"":""23660*_""}");
            Reject(temp, @"{""version"":3,""templateId"":""unknown"",""cells"":""23660*_""}");
            const string planet = @"{""format"":""petitmaker.planet"",""version"":";
            const string template = @",""template"":{""id"":""legacy"",""width"":4,""height"":2,""zones"":""0,1,5*2,4"",";
            const string planes = @"""terrain"":""2*9,002,0,1,3,0,9"",""water"":""3*1,2*0,1,0,1""";
            foreach (int v in new[] { 1, 2, 3 })
            {
                File.WriteAllText(temp, planet + v + template + planes + "}}");
                var old = TerrainMap.Load(temp);
                Check(old.Levels.SequenceEqual(new[] { 0,1,3,1,2,4,1,0 }) && old.Levels.SequenceEqual(old.BaseLevels),
                      "legacy planet heights");
                Check(old.Water.Count(b => b) == 2 && old.Water[2] && old.Water[5], "legacy planet water");
            }
            File.WriteAllText(temp, planet + 3 + template + planes + @",""cells"":""8*_""}}");
            var current = TerrainMap.Load(temp);
            Check(current.Levels.Max() == 1 && !current.Water.Any(b => b), "explicit cells take precedence");
            Reject(temp, planet + 4 + template + planes + "}}");
            foreach (string bad in new[] { @"""terrain"":""8*10""", @"""water"":""8*2""", @"""terrain"":null",
                                           @"""terrain"":""7*1""", @"""water"":""8*-1""" })
                Reject(temp, planet + 3 + template + bad + "}}");
            foreach (string cells in new[] { "23659*_", "23661*_", "2147483648*_", "23660*_,",
                                              "23660*t1:10", "0*_,23660*_", "23660*t2:1:FXXX" })
                Reject(temp, @"{""version"":3,""templateId"":""hexia"",""cells"":""" + cells + @"""}");
        }
        finally
        {
            File.Delete(temp);
            Directory.Delete(dir);
        }
        Console.WriteLine("PASS v1-3 planet, terrain, water and invalid-input checks");
        return 0;
    }
}
