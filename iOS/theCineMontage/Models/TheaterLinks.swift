import Foundation

enum TicketRegionCode: String, CaseIterable, Identifiable, Hashable {
    case us = "US"
    case india = "IN"
    case gb = "GB"
    case global = "GLOBAL"

    var id: String { rawValue }

    var label: String {
        switch self {
        case .us: return "United States"
        case .india: return "India"
        case .gb: return "United Kingdom"
        case .global: return "All Regions / Global"
        }
    }

    var shortLabel: String {
        switch self {
        case .us: return "US"
        case .india: return "India"
        case .gb: return "UK"
        case .global: return "Global"
        }
    }
}

struct TicketPartnerLink: Identifiable, Hashable {
    let id: String
    let label: String
    let shortLabel: String
    let url: URL
    let primary: Bool
}

enum CineTheaterLinks {
    private static let usTimeZonePrefixes = [
        "America/New_York",
        "America/Chicago",
        "America/Denver",
        "America/Los_Angeles",
        "America/Phoenix",
        "America/Anchorage",
        "America/Detroit",
        "America/Boise",
        "America/Juneau",
        "America/Indiana/",
        "America/Kentucky/",
        "America/North_Dakota/",
        "Pacific/Honolulu",
        "US/",
    ]

    /// Detects the user's live region from device timezone & locale on every fresh app session
    /// (zero GPS permission prompt, never trapped on a stale saved region).
    static func detectDefaultRegion() -> TicketRegionCode {
        let tz = TimeZone.current.identifier
        let regionCode = Locale.current.region?.identifier.uppercased() ?? ""

        if tz.contains("Kolkata") || tz.contains("Calcutta") || regionCode == "IN" {
            return .india
        }
        if tz == "Europe/London" || tz == "Europe/Belfast" || tz == "GB" || regionCode == "GB" {
            return .gb
        }
        if usTimeZonePrefixes.contains(where: { tz.hasPrefix($0) }) || regionCode == "US" {
            return .us
        }
        return .global
    }

    /// Hybrid theater links matching theCineMontage website:
    /// - Row 1 (primary): Google live local showtimes (`<Title> movie showtimes near me`)
    /// - Row 2 (secondary): Direct official cinema websites (non-affiliated, $0 commission).
    static func buildLinks(title: String, region: TicketRegionCode) -> [TicketPartnerLink] {
        let cleanTitle = title.trimmingCharacters(in: .whitespacesAndNewlines)
        let query = "\(cleanTitle) movie showtimes near me"
        let encoded = query.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? cleanTitle
        let googleURL = URL(string: "https://www.google.com/search?q=\(encoded)")!

        switch region {
        case .us:
            return [
                TicketPartnerLink(id: "google-us", label: "Search US Showtimes", shortLabel: "US Showtimes", url: googleURL, primary: true),
                TicketPartnerLink(id: "fandango", label: "Fandango", shortLabel: "Fandango", url: URL(string: "https://www.fandango.com/")!, primary: false),
                TicketPartnerLink(id: "atom", label: "Atom Tickets", shortLabel: "Atom", url: URL(string: "https://www.atomtickets.com/")!, primary: false),
                TicketPartnerLink(id: "amc", label: "AMC Theatres", shortLabel: "AMC", url: URL(string: "https://www.amctheatres.com/")!, primary: false),
                TicketPartnerLink(id: "regal", label: "Regal Cinemas", shortLabel: "Regal", url: URL(string: "https://www.regmovies.com/")!, primary: false),
                TicketPartnerLink(id: "cinemark", label: "Cinemark", shortLabel: "Cinemark", url: URL(string: "https://www.cinemark.com/")!, primary: false),
            ]
        case .india:
            return [
                TicketPartnerLink(id: "google-in", label: "Search India Showtimes", shortLabel: "India Showtimes", url: googleURL, primary: true),
                TicketPartnerLink(id: "bookmyshow", label: "BookMyShow", shortLabel: "BookMyShow", url: URL(string: "https://in.bookmyshow.com/")!, primary: false),
                TicketPartnerLink(id: "district", label: "District", shortLabel: "District", url: URL(string: "https://www.district.in/movies")!, primary: false),
                TicketPartnerLink(id: "pvr-inox", label: "PVR INOX", shortLabel: "PVR INOX", url: URL(string: "https://www.pvrcinemas.com/")!, primary: false),
            ]
        case .gb:
            return [
                TicketPartnerLink(id: "google-uk", label: "Search UK Showtimes", shortLabel: "UK Showtimes", url: googleURL, primary: true),
                TicketPartnerLink(id: "odeon", label: "ODEON", shortLabel: "ODEON", url: URL(string: "https://www.odeon.co.uk/")!, primary: false),
                TicketPartnerLink(id: "vue", label: "Vue Cinemas", shortLabel: "Vue", url: URL(string: "https://www.myvue.com/")!, primary: false),
                TicketPartnerLink(id: "cineworld", label: "Cineworld", shortLabel: "Cineworld", url: URL(string: "https://www.cineworld.co.uk/")!, primary: false),
            ]
        case .global:
            return [
                TicketPartnerLink(id: "google-global", label: "Search Local Showtimes", shortLabel: "Local Showtimes", url: googleURL, primary: true),
                TicketPartnerLink(id: "fandango", label: "Fandango (US)", shortLabel: "Fandango", url: URL(string: "https://www.fandango.com/")!, primary: false),
                TicketPartnerLink(id: "bookmyshow", label: "BookMyShow (IN)", shortLabel: "BookMyShow", url: URL(string: "https://in.bookmyshow.com/")!, primary: false),
                TicketPartnerLink(id: "odeon", label: "ODEON (UK)", shortLabel: "ODEON", url: URL(string: "https://www.odeon.co.uk/")!, primary: false),
            ]
        }
    }
}
