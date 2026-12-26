using System.Net;
using Kerbscope.Core.Models;
using Kerbscope.Core.Recalls;
using Kerbscope.Infrastructure.GovUk;
using Microsoft.Extensions.Logging.Abstractions;

namespace Kerbscope.UnitTests;

public sealed class RecallCatalogueTests
{
    private const string Header =
        "Launch Date,Recalls Number,Make,Recalls Model Information,Concern,Defect,Remedy,Vehicle Numbers,Manufacturer Ref,Model,VIN Start,Vin End,Build Start,Build End";

    private static readonly DateOnly ReadOn = new(2026, 12, 26);

    [Theory]
    [InlineData("FORD", "FIESTA ZETEC", "FIESTA MCA")]
    [InlineData("VOLKSWAGEN", "GOLF LIFE", "GOLF 8")]
    [InlineData("BMW", "320D M SPORT", "3 SERIES SALOON")]
    [InlineData("BMW", "M340I XDRIVE", "3 SERIES")]
    [InlineData("BMW", "3 SERIES", "3 SERIES GRAN TOURISMO")]
    [InlineData("MERCEDES-BENZ", "C 220 D AMG LINE", "C-CLASS")]
    [InlineData("MERCEDES-BENZ", "C220", "C CLASS")]
    // DVSA's MOT records write most of these cars with one letter.
    [InlineData("MERCEDES-BENZ", "C", "C-CLASS")]
    [InlineData("MERCEDES-BENZ", "E", "E CLASS")]
    [InlineData("MERCEDES-BENZ", "A", "A-CLASS")]
    [InlineData("MERCEDES-BENZ", "V", "V CLASS")]
    [InlineData("MERCEDES-BENZ", "C AMG LINE", "C-CLASS")]
    [InlineData("MERCEDES-BENZ", "A 180 SPORT", "A CLASS (177)")]
    [InlineData("MERCEDES-BENZ", "SLK200", "SLK-CLASS")]
    [InlineData("LEXUS", "NX 300H", "LEXUS NX")]
    [InlineData("HONDA", "CR-V", "CRV HYBRID")]
    [InlineData("TOYOTA", "C-HR", "CH-R HYBRID")]
    [InlineData("TOYOTA", "HILUX", "HI LUX")]
    [InlineData("MAZDA", "MX-5", "MX5")]
    [InlineData("KIA", "CEED", "CEE`D")]
    [InlineData("VOLKSWAGEN", "UP", "UP!")]
    [InlineData("VOLKSWAGEN", "ID.3", "ID3")]
    [InlineData("DS", "DS 3", "DS3")]
    [InlineData("MINI", "COOPER S", "MINI 5- DOOR HATCH")]
    [InlineData("MINI", "COUNTRYMAN COOPER D", "Countryman")]
    [InlineData("MINI", "MINI (R60) COOPER S", "Countryman")]
    [InlineData("DS", "DS3 C-BACK PERFORMANCE LINE", "DS3 CROSSBACK")]
    [InlineData("DS", "DS3 CBK PRESTIGE", "DS3 CROSSBACK")]
    [InlineData("TOYOTA", "AYGO X PURE", "AYGO X")]
    [InlineData("RENAULT", "MEGANE SCENIC EXPRESSION", "SCENIC")]
    [InlineData("FORD", "FOCUS C-MAX ZETEC", "C-MAX")]
    [InlineData("MITSUBISHI", "SHOGUN PININ", "PAJERO PININ")]
    [InlineData("SMART", "FORTWO", "SMART FORTWO")]
    [InlineData("CITROEN", "GRAND C4 PICASSO", "C4 PICASSO")]
    [InlineData("LAND ROVER", "RANGE ROVER SPORT HSE", "RANGE ROVER SPORT")]
    // As the MOT records shorten long names.
    [InlineData("LAND ROVER", "R ROVER EVOQUE R-DYN HSE D A", "RANGE ROVER EVOQUE")]
    [InlineData("LAND ROVER", "RROVER EVOQUE R-DYN SE P300E A", "RANGE ROVER EVOQUE")]
    [InlineData("LAND ROVER", "R R EVOQUE R-DYN HSE D MHEV A", "RANGE ROVER EVOQUE")]
    [InlineData("LAND ROVER", "R ROVER SPRT HSE SLVR D MHEV A", "RANGE ROVER SPORT")]
    [InlineData("LAND ROVER", "R ROVER WSTMNSTR BLCK D MHEV A", "RANGE ROVER")]
    [InlineData("LAND ROVER", "RANGE ROVER SPT AUTOBIO PHEV A", "RANGE ROVER SPORT")]
    [InlineData("LAND ROVER", "RR SPORT HSE DYN BLACK P400E A", "RANGE ROVER SPORT")]
    [InlineData("LAND ROVER", "DISCOVERY SPT RDYN S+ D MHEV A", "DISCOVERY SPORT")]
    [InlineData("LAND ROVER", "DISCOVRY SPRT RDYN HSE P300E A", "DISCOVERY SPORT")]
    [InlineData("HYUNDAI", "TUCSON SE CONNECT T-GDI", "TUCSON")]
    [InlineData("KIA", "XCEED CONNECT ISG", "XCEED")]
    [InlineData("MAZDA", "3 SPORT NAV", "Mazda3")]
    [InlineData("MAZDA", "MAZDA 6", "MAZDA6")]
    [InlineData("VOLKSWAGEN", "TRANSPORTER T32", "T6 - (GOODS)")]
    [InlineData("VOLKSWAGEN", "CARAVELLE", "T6")]
    [InlineData("TOYOTA", "GR YARIS", "YARIS GR")]
    [InlineData("TOYOTA", "GR SUPRA", "SUPRA")]
    [InlineData("SEAT", "CUPRA ATECA", "ATECA")]
    [InlineData("ABARTH", "595 COMPETIZIONE", "500 ABARTH")]
    [InlineData("ABARTH", "500", "ABARTH")]
    [InlineData("VOLKSWAGEN", "GOLF MATCH PLUS", "GOLF")]
    [InlineData("FORD", "MUSTANG MACH-E", "MACH-E")]
    [InlineData("FORD", "GRAND C-MAX", "C-MAX")]
    [InlineData("MERCEDES-BENZ", "ML 350", "M CLASS")]
    [InlineData("MERCEDES-BENZ", "AMG A 45", "A-CLASS")]
    [InlineData("MG", "ZS", "MGZS")]
    [InlineData("MG", "MG5 EV", "MG5EV EXCLUSIVE")]
    [InlineData("MG", "MG4 EV", "MG4")]
    [InlineData("MAZDA", "CX-30 SPORT", "CX30")]
    [InlineData("HONDA", "E:NY1", "eNY 1")]
    [InlineData("MITSUBISHI", "ASX 4", "ASX")]
    [InlineData("AUDI", "TT RS", "TTRS")]
    [InlineData("AUDI", "TTS", "TT")]
    [InlineData("AUDI", "RS E-TRON GT", "E-TRON GT")]
    [InlineData("AUDI", "SQ8 E-TRON", "SQ8 E-TRON")]
    [InlineData("PORSCHE", "TAYCAN 4 CROSS TURISMO", "TAYCAN")]
    [InlineData("CITROEN", "C5 X", "C5X")]
    [InlineData("CITROEN", "E-C4 X", "C4X ELECTRIC")]
    [InlineData("BMW", "I7", "i7xDrive")]
    [InlineData("BMW", "420D", "4 SEPIES")]
    [InlineData("POLESTAR", "3", "PS3")]
    [InlineData("VOLKSWAGEN", "MOVE UP", "UP!")]
    [InlineData("VOLKSWAGEN", "MULTIVAN", "T7 MULTIVAN")]
    [InlineData("FIAT", "PANDA CROSS", "PANDA")]
    [InlineData("SUZUKI", "S-CROSS", "SX4 S-CROSS 2WD")]
    [InlineData("VOLVO", "V60 CROSS COUNTRY", "V60CC")]
    [InlineData("ALFA ROMEO", "GIULIETTA", "GUILIETTA")]
    [InlineData("HONDA", "E ADVANCE", "E")]
    public void Knows_the_same_car_under_two_names(string make, string record, string file) =>
        Assert.Equal(CarModelFamily.Of(make, record)?.Key, CarModelFamily.Of(make, file)!.Key);

    [Theory]
    [InlineData("FORD", "TRANSIT CUSTOM", "TRANSIT")]
    [InlineData("FORD", "TRANSIT", "TRANSIT CONNECT")]
    [InlineData("LAND ROVER", "RANGE ROVER", "RANGE ROVER EVOQUE")]
    [InlineData("LAND ROVER", "DISCOVERY", "DISCOVERY SPORT")]
    [InlineData("CITROEN", "C3", "C3 AIRCROSS")]
    [InlineData("TOYOTA", "YARIS", "YARIS CROSS")]
    [InlineData("TESLA", "MODEL 3", "MODEL S")]
    [InlineData("FIAT", "500", "500X")]
    [InlineData("HYUNDAI", "I10", "I20")]
    [InlineData("BMW", "320D", "5 SERIES")]
    [InlineData("BMW", "320D", "MINI")]
    [InlineData("MINI", "COOPER", "MINI COUNTRYMAN")]
    [InlineData("TOYOTA", "AYGO X-PRESSION", "AYGO X")]
    [InlineData("TOYOTA", "AYGO", "AYGO X")]
    [InlineData("RENAULT", "MEGANE", "MEGANE SCENIC")]
    [InlineData("FORD", "FOCUS ZETEC", "FOCUS C MAX")]
    [InlineData("MITSUBISHI", "SHOGUN SPORT EQUIPPE", "SHOGUN")]
    [InlineData("DS", "DS3 C-BACK", "DS3")]
    [InlineData("JEEP", "GRAND CHEROKEE", "CHEROKEE")]
    [InlineData("TOYOTA", "GR YARIS", "GR SUPRA")]
    [InlineData("MAZDA", "CX-30", "CX-60")]
    [InlineData("MAZDA", "MX-30", "MX-5")]
    [InlineData("HONDA", "E", "e:Ny1")]
    [InlineData("VOLKSWAGEN", "TRANSPORTER", "T7 MULTIVAN")]
    [InlineData("AUDI", "E-TRON", "E-TRON GT")]
    [InlineData("AUDI", "Q8", "Q8 E-TRON")]
    [InlineData("AUDI", "A6", "A6 E-TRON")]
    [InlineData("CITROEN", "C5 X", "C5 AIRCROSS")]
    [InlineData("TOYOTA", "GR YARIS", "YARIS")]
    [InlineData("VOLKSWAGEN", "GOLF", "GOLF PLUS")]
    [InlineData("FORD", "MUSTANG MACH-E", "MUSTANG")]
    [InlineData("HYUNDAI", "IONIQ 5", "IONIQ")]
    [InlineData("LAND ROVER", "DISCOVERY SPT RDYN S+ D MHEV A", "DISCOVERY")]
    [InlineData("LAND ROVER", "R ROVER SPRT HSE SLVR D MHEV A", "RANGE ROVER")]
    [InlineData("LAND ROVER", "R ROVER WSTMNSTR BLCK D MHEV A", "RANGE ROVER SPORT")]
    [InlineData("MERCEDES-BENZ", "E", "E SPRINTER")]
    [InlineData("LEXUS", "V300", "V")]
    [InlineData("PEUGEOT", "208", "E-208")]
    public void Keeps_other_cars_apart(string make, string record, string file) =>
        Assert.NotEqual(CarModelFamily.Of(make, record)?.Key, CarModelFamily.Of(make, file)!.Key);

    [Theory]
    [InlineData("FORD", "FIESTA ZETEC", "FIESTA")]
    [InlineData("HONDA", "CR-V SE", "CR-V")]
    [InlineData("MAZDA", "MX-5 SPORT", "MX-5")]
    [InlineData("BMW", "320D", "3 SERIES")]
    [InlineData("FORD", "TRANSIT CUSTOM 290", "TRANSIT CUSTOM")]
    [InlineData("LAND ROVER", "RANGE ROVER EVOQUE", "RANGE ROVER EVOQUE")]
    [InlineData("MAZDA", "MAZDA3 SPORT", "MAZDA 3")]
    [InlineData("MAZDA", "CX-30 SE-L", "CX-30")]
    [InlineData("MG", "MG4 EV", "MG 4")]
    [InlineData("MG MOTOR UK", "MG4 EV", "MG 4")]
    [InlineData("AUDI", "Q8 E-TRON", "Q8 E-TRON")]
    [InlineData("MITSUBISHI", "I-MIEV", "I-MIEV")]
    [InlineData("LAND ROVER", "R ROVER EVOQUE R-DYN HSE D A", "RANGE ROVER EVOQUE")]
    [InlineData("SUZUKI", "SX4 S-CROSS SZ4", "S-CROSS")]
    public void Names_the_family_as_the_record_does(string make, string model, string name) =>
        Assert.Equal(name, CarModelFamily.Of(make, model)!.Name);

    [Theory]
    [InlineData("PEUGEOT", "E-208", "PEUGEOT", "208")]
    [InlineData("KIA", "E-NIRO", "KIA", "NIRO")]
    [InlineData("AUDI", "RS3 SPORTBACK", "AUDI", "A3")]
    [InlineData("AUDI", "SQ5", "AUDI", "Q5")]
    [InlineData("VOLKSWAGEN", "CC GT", "VOLKSWAGEN", "PASSAT CC")]
    [InlineData("NISSAN", "NV300", "NISSAN", "X82 (NV300)")]
    [InlineData("KIA", "PRO CEED", "KIA", "CEED PHEV")]
    [InlineData("FIAT", "600E", "FIAT CHRYSLER AUTOMOBILES  UK LTD", "600 BEV")]
    [InlineData("AUDI", "SQ8 E-TRON", "AUDI", "Q8 E-TRON")]
    [InlineData("VOLKSWAGEN", "GOLF SV", "VW", "SPORTSVAN")]
    [InlineData("VOLKSWAGEN", "MULTIVAN", "VW", "T5")]
    [InlineData("CITROEN", "C4 X", "CITROEN", "C4")]
    [InlineData("MITSUBISHI", "I-MIEV", "MITSUBISHI", "I-CAR")]
    [InlineData("ABARTH", "500", "FIAT CHRYSLER AUTOMOBILES  UK LTD", "500 ABARTH")]
    [InlineData("RENAULT", "MASTER", "RENAULT TRUCK UK LTD", "MASTER")]
    [InlineData("JEEP", "COMPASS", "CHRYSLER UK LTD", "JEEP COMPASS")]
    public void Finds_a_car_on_the_lines_of_a_wider_name(string make, string model, string fileMake, string fileModel) =>
        Assert.Single(Find(Line(make: fileMake, model: fileModel), Car(make, model)).Items!);

    [Theory]
    [InlineData("C3", 1)]
    [InlineData("C3 AIRCROSS", 1)]
    [InlineData("C5", 0)]
    public void Reads_the_car_from_the_text_when_the_line_has_no_model(string model, int count)
    {
        var found = Find(Line(make: "CITROEN", model: "", concern: "Citroen C3 C3 Aircross Risk of Brake Bar Welding Breakage."), Car("CITROEN", model));

        Assert.Equal(count, found.Items?.Count ?? 0);
        Assert.All(found.Items ?? [], item => Assert.Empty(item.ListedFor));
    }

    [Fact]
    public void Reads_a_model_with_its_version_from_the_text() =>
        Assert.Single(Find(Line(make: "PEUGEOT", model: "", concern: "Peugeot 2008v2 Partner ESC software."), Car("PEUGEOT", "2008 GT")).Items!);

    [Fact]
    public void Knows_the_model_but_no_recall_that_fits_its_age()
    {
        var found = Find(Line(from: "01/01/2010", to: "31/12/2010"), Car());

        Assert.Equal(ModelRecallsStatus.Ready, found.Status);
        Assert.Empty(found.Items!);
    }

    [Theory]
    [InlineData("01/01/2016", "28/02/2017", "2017-03", true)]
    [InlineData("01/01/2016", "31/08/2016", "2017-03", false)]
    [InlineData("01/04/2017", "31/12/2017", "2017-03", false)]
    [InlineData("31/03/2017", "31/12/2017", "2017-03", true)]
    // Without the month, the whole year counts, and the end of the year before.
    [InlineData("01/12/2017", "31/12/2018", null, true)]
    [InlineData("01/01/2016", "01/07/2016", null, true)]
    [InlineData("01/01/2016", "30/06/2016", null, false)]
    public void Leaves_out_a_recall_whose_build_dates_do_not_fit(string from, string to, string? month, bool fits) =>
        Assert.Equal(fits ? 1 : 0, Find(Line(from: from, to: to), Car(month: month)).Items!.Count);

    [Theory]
    // First used in another country, so the UK plate came years after the build.
    [InlineData("01/05/2012", "31/05/2012", true)]
    [InlineData("01/01/2020", "28/02/2020", false)]
    public void Goes_by_the_year_of_manufacture_for_an_import(string from, string to, bool fits) =>
        Assert.Equal(fits ? 1 : 0, Find(Line(from: from, to: to), Car(year: 2012, month: "2020-03")).Items!.Count);

    [Theory]
    [InlineData("", "", "05/05/2018", 1)]
    [InlineData("", "", "05/05/2010", 0)]
    // Ends before it starts, so the dates say nothing.
    [InlineData("01/01/2018", "01/01/2009", "05/05/2018", 1)]
    [InlineData("not a date", "01/01/2009", "05/05/2018", 1)]
    public void Says_when_a_recall_has_no_build_dates(string from, string to, string launched, int count)
    {
        var items = Find(Line(from: from, to: to, launched: launched), Car()).Items!;

        Assert.Equal(count, items.Count);
        Assert.All(items, item => Assert.False(item.HasBuildDates));
    }

    [Theory]
    [InlineData("Vehicles are not to be driven and the joint must be checked", true)]
    [InlineData("The affected vehicles must not be driven until a new shaft is fitted", true)]
    [InlineData("THE MANUFACTURER HAS RECOMMENDED THAT VEHICLES ARE NOT DRIVEN UNTIL CHECKED", true)]
    [InlineData("STOP -DRIVE - the vehicle must be recovered", true)]
    [InlineData("Customers are requested to immediately stop driving their vehicles", true)]
    [InlineData("Owners instructed to not drive their vehicle", true)]
    [InlineData("DO NOT USE THE VEHICLE UNTIL FURTHER NOTICE", true)]
    [InlineData("You are advised not to drive the vehicle", true)]
    [InlineData("The manufacturer will contact keepers and advise not to use the vehicle", true)]
    [InlineData("Owners of affected vehicles should immediately cease using their vehicle", true)]
    [InlineData("BMW recommends to not use the vehicles until the repair is performed", true)]
    [InlineData("Do not operate the vehicle in any powertrain mode including the electric mode", true)]
    [InlineData("Do not use your vehicle with the front seats in a seat position that is far back", false)]
    [InlineData("Owners are instructed not to use the ISOFIX attachment points", false)]
    [InlineData("Certain software parameters were not used in production", false)]
    [InlineData("Bring the car to a safe stop using the engine", false)]
    [InlineData("It is recommended that the seat belt is not used", false)]
    [InlineData("Stop using the cruise control", false)]
    public void Reads_the_warning_not_to_drive(string words, bool isWarning) =>
        Assert.Equal(isWarning, Find(Line(remedy: words), Car()).Items!.Single().SaysDoNotDrive);

    [Fact]
    public void Puts_do_not_drive_first_and_then_the_newest()
    {
        var file = string.Join('\n',
            Line(number: "R/1", launched: "01/01/2018"),
            Line(number: "R/2", launched: "01/01/2020"),
            Line(number: "R/3", launched: "01/06/2017", remedy: "Do not drive the car."));

        Assert.Equal(["R/3", "R/2", "R/1"], Find(file, Car()).Items!.Select(item => item.Number));
    }

    [Fact]
    public void Joins_the_lines_of_one_recall()
    {
        var file = string.Join('\n',
            Line(number: "R/1", model: "FIESTA MCA", vehicles: "10"),
            Line(number: "R/1", model: "FIESTA", vehicles: "20"),
            Line(number: "R/2", vehicles: "1,234"),
            Line(number: "R/2", vehicles: "1,234"));

        var items = Find(file, Car()).Items!;

        Assert.Equal(2, items.Count);
        Assert.Equal(["FIESTA", "FIESTA MCA"], items[0].ListedFor);
        // Two different numbers could be parts of one recall or not, so we give none.
        Assert.Null(items[0].VehicleCount);
        Assert.Equal(1234, items[1].VehicleCount);
    }

    [Theory]
    [InlineData("LOSS OF STEERING CONTROL", "Loss of steering control.")]
    [InlineData("THE ABS ECU MAY FAIL ON A 320D", "The ABS ECU may fail on a 320D.")]
    [InlineData("THE SHAFT MAY BREAK. The steering may then fail i.e. when moving.", "The shaft may break. The steering may then fail i.e. when moving.")]
    [InlineData("  replace \uFFFD\uFFFD the   part. ", "Replace the part.")]
    [InlineData("ABS", "ABS.")]
    [InlineData("", "")]
    public void Tidies_only_capitals_and_spaces(string words, string expected) =>
        Assert.Equal(expected, Find(Line(remedy: words), Car()).Items!.Single().Remedy);

    [Theory]
    [InlineData("VOLKSWAGEN", "GOLF", 2017)]
    [InlineData("FORD", "CAPRI", 2017)]
    [InlineData("FORD", "Unknown", 2017)]
    [InlineData("MINI", "Unknown", 2017)]
    [InlineData("FORD", "", 2017)]
    [InlineData("", "", 2017)]
    [InlineData("FORD", "FIESTA", null)]
    public void Never_says_none_for_a_car_that_it_cannot_match(string make, string model, int? year)
    {
        var found = Find(Line(), Car(make, model, year));

        Assert.Equal(ModelRecallsStatus.ModelNotFound, found.Status);
        Assert.Null(found.Items);
    }

    [Fact]
    public void Leaves_out_motorcycles_and_parts()
    {
        var file = string.Join('\n', Line(), Line(number: "RCT/1"), Line(number: "R/9", make: "FORD MOTORCYCLES"));

        Assert.Equal("R/2018/001", Assert.Single(Find(file, Car()).Items!).Number);
    }

    [Theory]
    [InlineData("")]
    [InlineData("<html><body>Service unavailable</body></html>")]
    [InlineData(Header)]
    [InlineData("Launch Date,Make\n01/01/2018,FORD")]
    public void Refuses_a_text_that_is_not_the_file(string text) =>
        Assert.Throws<InvalidDataException>(() => RecallCatalogue.Read(new StringReader(text), ReadOn));

    [Fact]
    public async Task Keeps_the_last_copy_when_a_fetch_fails()
    {
        var whole = string.Join('\n', [Header, .. Enumerable.Range(1, 20).Select(i => Line(number: $"R/{i}"))]);
        var answers = new Queue<Func<HttpResponseMessage>>(
        [
            () => throw new HttpRequestException("No connection"),
            () => Answer(whole),
            () => new HttpResponseMessage(HttpStatusCode.ServiceUnavailable),
            () => Answer("<html>Sorry</html>"),
            // Cut off on its way here.
            () => Answer($"{Header}\n{Line()}"),
            () => throw new TaskCanceledException("Too slow"),
            // The time limit of the server's own HTTP clients is a kind of error that .NET does not know.
            () => throw new NotSupportedException("Something new"),
        ]);
        var file = new DvsaRecallFile(() => new HttpClient(new Answers(answers)), TimeProvider.System, NullLogger<DvsaRecallFile>.Instance, leastLines: 1);

        Assert.False(await file.RefreshAsync(CancellationToken.None));
        Assert.Equal(ModelRecallsStatus.Unavailable, file.Find(Car()).Status);
        Assert.True(await file.RefreshAsync(CancellationToken.None));
        while (answers.Count > 0)
        {
            Assert.False(await file.RefreshAsync(CancellationToken.None));
            Assert.Equal(20, file.Find(Car()).Items!.Count);
        }
    }

    [Fact]
    public async Task Refuses_a_first_file_that_is_far_too_short()
    {
        var answers = new Queue<Func<HttpResponseMessage>>([() => Answer($"{Header}\n{Line()}")]);
        var file = new DvsaRecallFile(() => new HttpClient(new Answers(answers)), TimeProvider.System, NullLogger<DvsaRecallFile>.Instance);

        Assert.False(await file.RefreshAsync(CancellationToken.None));
        Assert.Equal(ModelRecallsStatus.Unavailable, file.Find(Car()).Status);
    }

    [Theory]
    [InlineData("FORD", "FIESTA ZETEC", 2017)]
    [InlineData("VOLKSWAGEN", "GOLF LIFE", 2021)]
    [InlineData("VAUXHALL", "CORSA", 2015)]
    [InlineData("VAUXHALL", "ASTRA SRI", 2018)]
    [InlineData("VOLKSWAGEN", "POLO MATCH", 2014)]
    [InlineData("KIA", "PICANTO", 2025)]
    [InlineData("FORD", "TRANSIT CUSTOM", 2016)]
    [InlineData("NISSAN", "LEAF", 2020)]
    public void The_sample_file_knows_each_sample_car(string make, string model, int year)
    {
        var sample = new SampleModelRecalls(Path.Combine(AppContext.BaseDirectory, "data", "recalls", "sample.csv"));

        Assert.Equal(ModelRecallsStatus.Ready, sample.Find(Car(make, model, year)).Status);
    }

    private static ModelRecalls Find(string lines, DvlaVehicleRecord car) =>
        RecallCatalogue.Read(new StringReader($"{Header}\r\n{lines}"), ReadOn).Find(car);

    private static DvlaVehicleRecord Car(string make = "FORD", string model = "FIESTA ZETEC", int? year = 2017, string? month = null) =>
        new("YP17 KRI", make, model, year, "", "", null, null, "", "", "", "", MonthOfFirstRegistration: month);

    private static string Line(
        string number = "R/2018/001",
        string make = "FORD",
        string model = "FIESTA",
        string launched = "05/05/2018",
        string from = "01/01/2017",
        string to = "31/12/2017",
        string remedy = "Replace, \"the\" part.\nThen test it.",
        string vehicles = "100",
        string concern = "Concern") =>
        $"{launched},{number},{make},,{concern},Defect,\"{remedy.Replace("\"", "\"\"", StringComparison.Ordinal)}\",\"{vehicles}\",,{model},,,{from},{to}";

    private static HttpResponseMessage Answer(string text) => new(HttpStatusCode.OK) { Content = new StringContent(text) };

    private sealed class Answers(Queue<Func<HttpResponseMessage>> answers) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(answers.Dequeue()());
    }
}
