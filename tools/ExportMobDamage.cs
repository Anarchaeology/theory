// Writes data/mob-damage.json, the one data file behind the mob weapon damage page, from the measured hits in a
// theorycrafter checkout:
//
//   HitData/mob-damage/hits.tsv  one row per hit: the mob, its attack, its target, what was seen and what the formula gives
//
// Each row is worked out again here, by the measured formula, and must come to what the table says. Left out: hits taken
// from a video, hits that only bound the formula rather than match it, and a few by name (leftOut, below).
//
//   dotnet run ExportMobDamage.cs -- "PATH\TO\ao-theorycrafter" "..\data\mob-damage.json"

using System.Diagnostics;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

if (args.Length != 2)
{
    Console.Error.WriteLine("usage: dotnet run ExportMobDamage.cs -- <theorycrafter checkout> <output .json>");
    return 2;
}
string repo = args[0], output = args[1];
var inv = CultureInfo.InvariantCulture;

// Hits left out by name, by mob and the damage seen. The Trickster's isn't a check of the formula. The
// Convict likely buffed itself between its crits (the page says so).
var leftOut = new HashSet<(string Mob, int Seen)>
{
    ("Real Mean Trickster", 765),
    ("Real Mean Convict", 1109), ("Real Mean Convict", 1320), ("Real Mean Convict", 1401),
};

string[] lines = File.ReadAllLines(Path.Combine(repo, "HitData", "mob-damage", "hits.tsv"));
string[] head = lines[0].Split('\t');
int At(string name) => Array.IndexOf(head, name) is var i && i >= 0 ? i : throw new InvalidDataException($"hits.tsv: no column {name}");
int mob = At("mob"), level = At("level"), skill = At("skill"), attack = At("attack"), held = At("held weapon"), aao = At("aao"),
    flat = At("flat damage"), targetLevel = At("target level"), listed = At("on its list"), boost = At("boost %"), ar = At("ar"),
    targetAc = At("target ac"), reflect = At("reflect %"), hit = At("hit"), seen = At("seen"), formula = At("formula"), note = At("note");

// A whole number; an empty cell is 0.
int Number(string s) => s.Length == 0 ? 0 : int.Parse(s, NumberStyles.AllowLeadingSign | NumberStyles.AllowThousands, inv);
string Text(string s) => "\"" + s.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\"";

var kept = new List<string>();
int filmed = 0, bounds = 0, named = 0;
for (int i = 1; i < lines.Length; i++)
{
    if (lines[i].Length == 0) continue;
    string[] r = lines[i].Split('\t');
    if (r.Length < head.Length - 1) throw new InvalidDataException($"hits.tsv line {i + 1}: {r.Length} cells, short of the {head.Length - 1} it needs");
    string why = r.Length > note ? r[note] : "";
    if (why.StartsWith("from a video")) { filmed++; continue; }
    if (why.Contains("a bound")) { bounds++; continue; }

    int mobLevel = Number(r[level]), onTop = Number(r[targetLevel]), targets = Number(r[listed]);
    if (leftOut.Contains((r[mob], Number(r[seen])))) { named++; continue; }

    var range = Regex.Match(r[attack], @"^(\d+)-(\d+) \((\d+)\)$");
    if (!range.Success) throw new InvalidDataException($"hits.tsv line {i + 1}: an attack of \"{r[attack]}\"");
    int min = Number(range.Groups[1].Value), max = Number(range.Groups[2].Value), crit = Number(range.Groups[3].Value);

    // The held weapon: its name where it has a plain one, its MBS where that's given.
    var mbsGiven = Regex.Match(r[held], @"MBS ([\d,]+)");
    int? mbs = mbsGiven.Success ? Number(mbsGiven.Groups[1].Value) : null;
    string weapon = Regex.Replace(r[held], @"\s*\(.*\)$", "");
    if (weapon.StartsWith("a ") || weapon.Contains('_')) weapon = "a weapon";

    // The hit worked out again. Early in a fight the boost isn't the formula's yet: there it's the table's own, the one the
    // hit showed, so the hit doesn't check the formula and no damage by the formula is written for it.
    bool early = why.StartsWith("early in the fight");
    int b = early ? Number(r[boost]) : Math.Clamp(20 * targets + 3 * (mobLevel - onTop), 0, 150) / 8;
    int uncapped = Number(r[skill]) * (100 + b) / 100 + Number(r[aao]), cap = Math.Min(3950, mbs ?? 3950), worked = Math.Min(uncapped, cap);
    // A hit at its AR cap can't show the mob's skill, so none is written for it.
    bool capped = uncapped >= cap;
    double mult = 1 + worked / 400.0;
    int low = (int)Math.Ceiling(min * mult), high = Math.Max(low, (int)Math.Ceiling(max * mult) - Number(r[targetAc]) / 10);
    int damage = Number(r[flat]) + r[hit] switch
    {
        "crit" => high + (int)Math.Ceiling(crit * mult),
        "smallest" => low,
        _ => throw new InvalidDataException($"hits.tsv line {i + 1}: a hit of \"{r[hit]}\""),
    };
    damage = damage > 13000 ? 11500 + (damage - 13000) / 4 : damage > 10000 ? 10000 + (damage - 10000) / 2 : damage;
    damage = damage * (100 - Number(r[reflect])) / 100;
    if (b != Number(r[boost]) || worked != Number(r[ar]) || damage != Number(r[formula]))
        throw new InvalidDataException($"hits.tsv line {i + 1}: {r[mob]}'s hit works out at boost {b}, AR {worked}, damage {damage}; the table says {r[boost]}, {r[ar]}, {r[formula]}");

    // Where how many were on its list wasn't noted (a hit at its AR cap, so it makes no difference), neither that nor the
    // boost is known.
    bool uncounted = why.StartsWith("how many on its list not noted");
    if (uncounted && !capped) throw new InvalidDataException($"hits.tsv line {i + 1}: how many on its list isn't noted, and it isn't at its AR cap");

    kept.Add($"{{ \"mob\": {Text(r[mob])}, \"mobLevel\": {mobLevel}, \"skill\": {(capped ? "null" : Number(r[skill]).ToString(inv))}, \"aao\": {Number(r[aao])}, " +
             $"\"min\": {min}, \"max\": {max}, \"critBonus\": {crit}, \"added\": {Number(r[flat])}, " +
             $"\"weapon\": {(weapon.Length == 0 ? "null" : Text(weapon))}, \"mbs\": {(mbs is int m ? m.ToString(inv) : "null")}, " +
             $"\"targets\": {(uncounted ? "null" : targets.ToString(inv))}, \"onTop\": {onTop}, \"ac\": {Number(r[targetAc])}, \"reflect\": {Number(r[reflect])}, " +
             $"\"early\": {(early ? "true" : "false")}, \"boost\": {(uncounted ? "null" : b.ToString(inv))}, \"ar\": {worked}, \"hit\": \"{r[hit]}\", \"seen\": {Number(r[seen])}, \"formula\": {(early ? "null" : damage.ToString(inv))} }}");
}
if (kept.Count == 0) throw new InvalidDataException("hits.tsv: no hits kept");
// The page says the video's hits aren't among its own: none found means the table's note on them has changed.
if (filmed == 0) throw new InvalidDataException("hits.tsv: no hits noted as from a video");
if (named != leftOut.Count) throw new InvalidDataException($"hits.tsv: {named} hits left out by name, not the {leftOut.Count} named here");

// The commit the hits were read at, when the folder is a git checkout.
string? commit = null;
try
{
    var git = Process.Start(new ProcessStartInfo("git", "rev-parse --short HEAD")
        { WorkingDirectory = repo, RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false })!;
    string text = git.StandardOutput.ReadToEnd().Trim();
    git.WaitForExit();
    if (git.ExitCode == 0 && Regex.IsMatch(text, "^[0-9a-f]{7,40}$")) commit = text;
}
catch { /* no git: the file just doesn't name a commit */ }

// Written by hand rather than by a serializer so that a new hit shows up as a one-line change.
var json = new StringBuilder();
json.Append("{\n");
json.Append($"  \"updated\": \"{DateTime.UtcNow:yyyy-MM-dd}\",\n");
if (commit != null) json.Append($"  \"sourceCommit\": \"{commit}\",\n");
json.Append("  \"hits\": [\n");
for (int i = 0; i < kept.Count; i++) json.Append($"    {kept[i]}{(i < kept.Count - 1 ? "," : "")}\n");
json.Append("  ]\n}\n");

Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(output))!);
File.WriteAllText(output, json.ToString(), new UTF8Encoding(false));
Console.WriteLine($"{output}: {kept.Count} hits; left out {filmed} from a video, {bounds} that only bound it, {named} by name" +
                  (commit != null ? $", from {commit}" : ""));
return 0;
