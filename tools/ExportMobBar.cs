// Writes data/mob-bar.json, the one data file behind the mob agg/def bar page, from the mob lab's tests in a
// theorycrafter checkout:
//
//   HitData/mob-bar/tests.tsv     one row per test: its capture and its setup in a line, by level
//   HitData/mob-bar/readings.tsv  one row per bar a mob sent in those tests, fitted to the measured rule
//
// Kept: each bar that fits the rule with the members the capture shows (all of them, or fewer: one who left, or joined a
// moment before). Left out: a fight's opening bar, which doesn't follow the rule, and a bar that fits only with more on
// the mob's list than the capture shows. Only the numbers are read, with each mob's name and each test's setup.
//
//   dotnet run ExportMobBar.cs -- "PATH\TO\ao-theorycrafter" "..\data\mob-bar.json"

using System.Diagnostics;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

if (args.Length != 2)
{
    Console.Error.WriteLine("usage: dotnet run ExportMobBar.cs -- <theorycrafter checkout> <output .json>");
    return 2;
}
string repo = args[0], output = args[1];
var inv = CultureInfo.InvariantCulture;
string folder = Path.Combine(repo, "HitData", "mob-bar");

// A table's rows, each checked to reach every column read from it (a later, optional column may be trimmed away), and the
// place of each of those columns.
(List<string[]> Rows, Dictionary<string, int> At) Table(string name, params string[] read)
{
    string[] lines = File.ReadAllLines(Path.Combine(folder, name));
    string[] head = lines[0].Split('\t');
    var at = read.ToDictionary(c => c, c => Array.IndexOf(head, c) is var i && i >= 0 ? i : throw new InvalidDataException($"{name}: no column {c}"));
    int needed = at.Values.Max() + 1;
    var rows = new List<string[]>();
    for (int i = 1; i < lines.Length; i++)
    {
        if (lines[i].Length == 0) continue;
        string[] cells = lines[i].Split('\t');
        if (cells.Length < needed)
            throw new InvalidDataException($"{name} line {i + 1}: {cells.Length} cells, short of the {needed} it needs");
        rows.Add(cells);
    }
    return (rows, at);
}

var (testRows, tc) = Table("tests.tsv", "capture", "setup");
var tests = testRows.Select(r => (Capture: r[tc["capture"]], Setup: r[tc["setup"]])).ToList();

var (rows, c) = Table("readings.tsv", "capture", "t", "mob", "mob_level", "members", "reading", "opening", "counted", "on_top", "rule");
int capture = c["capture"], t = c["t"], mob = c["mob"], mobLevel = c["mob_level"], members = c["members"], reading = c["reading"],
    opening = c["opening"], counted = c["counted"], onTop = c["on_top"], rule = c["rule"];

int Number(string s) => int.Parse(s, NumberStyles.AllowLeadingSign, inv);
// The measured rule, as the page draws it: 20 for each counted, 3 for each level over the one on top (none: nobody on
// top, the 20s alone), held to 0..150.
int Rule(int mobLevel, int counted, int? top) => Math.Clamp(20 * counted + (top is int l ? 3 * (mobLevel - l) : 0), 0, 150);
string Text(string s) => s.Replace("\\", "\\\\").Replace("\"", "\\\"");

var kept = new List<string>();
int openings = 0, unseen = 0, unfit = 0;
foreach (string[] r in rows)
{
    if (r[opening] == "yes") { openings++; continue; }
    if (r[rule].Length == 0) { unfit++; continue; }
    // The fit, checked first: its count and level on top must give the bar by the rule, whatever else the row says.
    int count = Number(r[counted]), listed = r[members].Split(',').Length, bar = Number(r[reading]);
    int? onTopLevel = r[onTop] == "none" ? null : Number(r[onTop]);
    int worked = Rule(Number(r[mobLevel]), count, onTopLevel);
    if (worked != bar || Number(r[rule]) != bar)
        throw new InvalidDataException($"readings.tsv: a {bar} at {r[capture]} {r[t]} s whose fit gives {worked} (the table says {r[rule]})");
    if (count > listed) { unseen++; continue; }   // fits only with more on the list than the capture shows
    int test = tests.FindIndex(x => x.Capture == r[capture]);
    if (test < 0) throw new InvalidDataException($"readings.tsv: capture {r[capture]} isn't in tests.tsv");
    string list = string.Join(", ", r[members].Split(',').Select(m => m.EndsWith('n')
        ? $"{{ \"level\": {Number(m[..^1])}, \"player\": false }}" : $"{{ \"level\": {Number(m)}, \"player\": true }}"));
    string top = r[onTop] == "none" ? "null" : Number(r[onTop]).ToString(inv);
    kept.Add($"{{ \"test\": {test}, \"t\": {double.Parse(r[t], inv).ToString("0.0", inv)}, \"mob\": \"{Text(r[mob])}\", \"mobLevel\": {Number(r[mobLevel])}, " +
             $"\"members\": [{list}], \"counted\": {Number(r[counted])}, \"onTop\": {top}, \"bar\": {bar} }}");
}
if (kept.Count == 0) throw new InvalidDataException("readings.tsv: no bars kept");

// The commit the readings were read at, when the folder is a git checkout.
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

// Written by hand rather than by a serializer so that a new reading shows up as a one-line change.
var json = new StringBuilder();
json.Append("{\n");
json.Append($"  \"updated\": \"{DateTime.UtcNow:yyyy-MM-dd}\",\n");
if (commit != null) json.Append($"  \"sourceCommit\": \"{commit}\",\n");
json.Append("  \"tests\": [\n");
for (int i = 0; i < tests.Count; i++) json.Append($"    \"{Text(tests[i].Setup)}\"{(i < tests.Count - 1 ? "," : "")}\n");
json.Append("  ],\n  \"readings\": [\n");
for (int i = 0; i < kept.Count; i++) json.Append($"    {kept[i]}{(i < kept.Count - 1 ? "," : "")}\n");
json.Append("  ]\n}\n");

Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(output))!);
File.WriteAllText(output, json.ToString(), new UTF8Encoding(false));
Console.WriteLine($"{output}: {kept.Count} bars from {tests.Count} tests; left out {openings} openings, {unseen} that fit only with more on the list" +
                  (unfit > 0 ? $", {unfit} that don't fit" : "") + (commit != null ? $", from {commit}" : ""));
return 0;
