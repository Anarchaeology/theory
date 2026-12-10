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

(string[] Header, List<string[]> Rows) Table(string name)
{
    string[] lines = File.ReadAllLines(Path.Combine(folder, name));
    return (lines[0].Split('\t'), lines.Skip(1).Where(l => l.Length > 0).Select(l => l.Split('\t')).ToList());
}
int Column(string[] header, string name, string file) =>
    Array.IndexOf(header, name) is var at && at >= 0 ? at : throw new InvalidDataException($"{file}: no column {name}");

var (testHeader, testRows) = Table("tests.tsv");
int tCapture = Column(testHeader, "capture", "tests.tsv"), tSetup = Column(testHeader, "setup", "tests.tsv");
var tests = testRows.Select(r => (Capture: r[tCapture], Setup: r[tSetup])).ToList();

var (header, rows) = Table("readings.tsv");
int capture = Column(header, "capture", "readings.tsv"), t = Column(header, "t", "readings.tsv"), mob = Column(header, "mob", "readings.tsv"),
    mobLevel = Column(header, "mob_level", "readings.tsv"), members = Column(header, "members", "readings.tsv"),
    reading = Column(header, "reading", "readings.tsv"), opening = Column(header, "opening", "readings.tsv"),
    counted = Column(header, "counted", "readings.tsv"), onTop = Column(header, "on_top", "readings.tsv"),
    rule = Column(header, "rule", "readings.tsv"), how = Column(header, "how", "readings.tsv");

int Number(string s) => int.Parse(s, NumberStyles.AllowLeadingSign, inv);
string Text(string s) => s.Replace("\\", "\\\\").Replace("\"", "\\\"");

var kept = new List<string>();
int openings = 0, unseen = 0, unfit = 0;
foreach (string[] r in rows)
{
    if (r[opening] == "yes") { openings++; continue; }
    if (r[rule].Length == 0) { unfit++; continue; }
    if (r[how].Contains("more than the capture shows")) { unseen++; continue; }
    int test = tests.FindIndex(x => x.Capture == r[capture]);
    if (test < 0) throw new InvalidDataException($"readings.tsv: capture {r[capture]} isn't in tests.tsv");
    int bar = Number(r[reading]);
    if (Number(r[rule]) != bar) throw new InvalidDataException($"readings.tsv: a fit whose rule ({r[rule]}) isn't its bar ({bar})");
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
