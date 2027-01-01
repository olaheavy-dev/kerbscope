using Kerbscope.Core.Recalls;

namespace Kerbscope.UnitTests;

/// <summary>One text for each recall, for the new search (#670).</summary>
public sealed class RecallTextTests
{
    private const string Header =
        "Launch Date,Recalls Number,Make,Recalls Model Information,Concern,Defect,Remedy,Vehicle Numbers,Manufacturer Ref,Model,VIN Start,Vin End,Build Start,Build End";

    [Fact]
    public void Joins_the_lines_of_one_recall()
    {
        var recall = Assert.Single(Read(Line(model: "Golf"), Line(model: "CADDY"), Line(model: "GOLF"), Line(model: "")));

        Assert.Equal("R/2018/001", recall.Number);
        Assert.Equal("FORD", recall.Make);
        Assert.Equal(new DateOnly(2018, 5, 5), recall.LaunchedOn);
        Assert.Equal(["CADDY", "GOLF"], recall.Models);
        Assert.Equal("Risk of fire. The pump may leak. Replace the pump.", recall.Words);
    }

    [Fact]
    public void Keeps_both_texts_of_one_recall_in_an_order_that_the_file_cannot_change()
    {
        string[] lines = [Line(defect: "B) THE HARNESS MAY CHAFE"), Line(defect: "A) THE BOLTS MAY SLACKEN")];

        var recall = Assert.Single(Read(lines));

        Assert.Equal("Risk of fire. A) the bolts may slacken. Replace the pump. B) the harness may chafe.", recall.Words);
        Assert.Equal(recall.Words, Assert.Single(Read([.. lines.Reverse()])).Words);
    }

    [Theory]
    [InlineData("R/2018/001", RecallKind.Vehicle)]
    [InlineData("r/2018/001", RecallKind.Vehicle)]
    [InlineData("RM/2018/001", RecallKind.Motorcycle)]
    [InlineData("RSPV/2018/001", RecallKind.SpecialVehicle)]
    [InlineData("RCOMP/93/002", RecallKind.Part)]
    [InlineData("RTW/2018/001", RecallKind.TyreOrWheel)]
    [InlineData("RCT/2018/001", RecallKind.CommercialTrailer)]
    [InlineData("RPT/2018/001", RecallKind.LightTrailer)]
    [InlineData("RPC/2018/001", RecallKind.Bicycle)]
    [InlineData("RX/2018/001", RecallKind.Other)]
    [InlineData("2018", RecallKind.Other)]
    public void Keeps_every_kind(string number, RecallKind kind) => Assert.Equal(kind, Assert.Single(Read(Line(number))).Kind);

    [Fact]
    public void Leaves_out_a_line_that_nobody_could_find_at_DVSA() =>
        Assert.Equal("R/3", Assert.Single(Read(Line(""), Line("R/1", launched: "soon"), Line("R/2", make: " "), Line("R/3"))).Number);

    [Fact]
    public void Reads_commas_quotes_and_line_breaks_in_a_text() =>
        Assert.Equal(
            "Risk of fire. The pump, \"new\" type, may leak. Replace the pump.",
            Assert.Single(Read(Line(defect: "\"The pump, \"\"new\"\" type,\r\nmay leak\""))).Words);

    /// <summary>Other separators than a comma can stand more often in a text.</summary>
    [Fact]
    public void Does_not_guess_the_separator() =>
        Assert.Equal(2, Read(Line("R/1", defect: "a;b;c;d;e;f;g;h;i;j;k;l;m;n;o;p;q"), Line("R/2", defect: "a|b|c|d|e|f|g|h|i|j|k|l|m|n|o|p|q")).Count);

    [Theory]
    [InlineData("")]
    [InlineData("<html><body>Service unavailable</body></html>")]
    [InlineData(Header)]
    [InlineData("Launch Date,Make\n01/01/2018,FORD")]
    public void Refuses_a_text_that_is_not_the_file(string text) =>
        Assert.Throws<InvalidDataException>(() => RecallText.ReadAll(new StringReader(text)));

    private static IReadOnlyList<RecallText> Read(params string[] lines) =>
        RecallText.ReadAll(new StringReader(string.Join("\r\n", [Header, .. lines])));

    private static string Line(
        string number = "R/2018/001",
        string make = "Ford",
        string model = "FIESTA",
        string launched = "05/05/2018",
        string defect = "THE PUMP MAY LEAK") =>
        $"{launched},{number},{make},,RISK OF FIRE,{defect},REPLACE THE PUMP,100,,{model},,,01/01/2017,31/12/2017";
}
