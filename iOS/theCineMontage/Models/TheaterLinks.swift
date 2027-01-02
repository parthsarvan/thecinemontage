import Foundation
import SwiftUI

enum TicketRegionCode: String, CaseIterable, Identifiable, Hashable {
    case us = "US"
    case gb = "GB"
    case india = "IN"
    case ca = "CA"
    case au = "AU"
    case nz = "NZ"
    case ie = "IE"
    case fr = "FR"
    case de = "DE"
    case es = "ES"
    case it = "IT"
    case nl = "NL"
    case se = "SE"
    case jp = "JP"
    case kr = "KR"
    case sg = "SG"
    case ae = "AE"
    case mx = "MX"
    case br = "BR"
    case za = "ZA"
    case global = "GLOBAL"

    var id: String { rawValue }

    var flag: String {
        switch self {
        case .us: return "🇺🇸"
        case .gb: return "🇬🇧"
        case .india: return "🇮🇳"
        case .ca: return "🇨🇦"
        case .au: return "🇦🇺"
        case .nz: return "🇳🇿"
        case .ie: return "🇮🇪"
        case .fr: return "🇫🇷"
        case .de: return "🇩🇪"
        case .es: return "🇪🇸"
        case .it: return "🇮🇹"
        case .nl: return "🇳🇱"
        case .se: return "🇸🇪"
        case .jp: return "🇯🇵"
        case .kr: return "🇰🇷"
        case .sg: return "🇸🇬"
        case .ae: return "🇦🇪"
        case .mx: return "🇲🇽"
        case .br: return "🇧🇷"
        case .za: return "🇿🇦"
        case .global: return "🌍"
        }
    }

    var label: String {
        switch self {
        case .us: return "United States"
        case .gb: return "United Kingdom"
        case .india: return "India"
        case .ca: return "Canada"
        case .au: return "Australia"
        case .nz: return "New Zealand"
        case .ie: return "Ireland"
        case .fr: return "France"
        case .de: return "Germany"
        case .es: return "Spain"
        case .it: return "Italy"
        case .nl: return "Netherlands"
        case .se: return "Sweden"
        case .jp: return "Japan"
        case .kr: return "South Korea"
        case .sg: return "Singapore"
        case .ae: return "United Arab Emirates"
        case .mx: return "Mexico"
        case .br: return "Brazil"
        case .za: return "South Africa"
        case .global: return "Global (All Markets)"
        }
    }

    var shortLabel: String {
        switch self {
        case .us: return "US"
        case .gb: return "UK"
        case .india: return "India"
        case .ca: return "Canada"
        case .au: return "Australia"
        case .nz: return "New Zealand"
        case .ie: return "Ireland"
        case .fr: return "France"
        case .de: return "Germany"
        case .es: return "Spain"
        case .it: return "Italy"
        case .nl: return "Netherlands"
        case .se: return "Sweden"
        case .jp: return "Japan"
        case .kr: return "South Korea"
        case .sg: return "Singapore"
        case .ae: return "UAE"
        case .mx: return "Mexico"
        case .br: return "Brazil"
        case .za: return "South Africa"
        case .global: return "Global"
        }
    }

    var isEnglishCoreMarket: Bool {
        switch self {
        case .us, .gb, .ca, .au, .nz, .ie:
            return true
        default:
            return false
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
    private static let timeZoneRules: [(prefixes: [String], code: TicketRegionCode)] = [
        (["Asia/Kolkata", "Asia/Calcutta"], .india),
        (["Europe/London", "Europe/Belfast", "GB"], .gb),
        (["Europe/Dublin"], .ie),
        (["Europe/Paris"], .fr),
        (["Europe/Berlin", "Europe/Busingen"], .de),
        (["Europe/Madrid", "Atlantic/Canary", "Africa/Ceuta"], .es),
        (["Europe/Rome"], .it),
        (["Europe/Amsterdam"], .nl),
        (["Europe/Stockholm"], .se),
        (["Asia/Tokyo"], .jp),
        (["Asia/Seoul"], .kr),
        (["Asia/Singapore"], .sg),
        (["Asia/Dubai"], .ae),
        (["Australia/"], .au),
        (["Pacific/Auckland", "Pacific/Chatham"], .nz),
        (["Africa/Johannesburg"], .za),
        (["America/Toronto", "America/Vancouver", "America/Montreal", "America/Edmonton", "America/Winnipeg", "America/Halifax", "America/St_Johns", "America/Regina", "Canada/"], .ca),
        (["America/Mexico_City", "America/Monterrey", "America/Tijuana", "America/Cancun", "America/Merida", "America/Chihuahua", "Mexico/"], .mx),
        (["America/Sao_Paulo", "America/Fortaleza", "America/Recife", "America/Bahia", "America/Manaus", "America/Belem", "Brazil/"], .br),
        (["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Phoenix", "America/Anchorage", "America/Detroit", "America/Boise", "America/Juneau", "America/Indiana/", "America/Kentucky/", "America/North_Dakota/", "Pacific/Honolulu", "US/"], .us),
    ]

    /// Detects the user's live region from device timezone & locale on every fresh app session
    /// across all 20 supported cinema markets (zero GPS permission prompt).
    static func detectDefaultRegion() -> TicketRegionCode {
        let tz = TimeZone.current.identifier
        for rule in timeZoneRules {
            if rule.prefixes.contains(where: { tz == $0 || tz.hasPrefix($0) }) {
                return rule.code
            }
        }
        let regionCode = Locale.current.region?.identifier.uppercased() ?? ""
        if let matched = TicketRegionCode(rawValue: regionCode), matched != .global {
            return matched
        }
        return .global
    }

    private static func chains(for region: TicketRegionCode) -> [(id: String, label: String, shortLabel: String, url: String)] {
        switch region {
        case .us:
            return [
                ("fandango", "Fandango", "Fandango", "https://www.fandango.com/"),
                ("atom", "Atom Tickets", "Atom", "https://www.atomtickets.com/"),
                ("amc", "AMC Theatres", "AMC", "https://www.amctheatres.com/"),
                ("regal", "Regal Cinemas", "Regal", "https://www.regmovies.com/"),
                ("cinemark", "Cinemark", "Cinemark", "https://www.cinemark.com/"),
            ]
        case .india:
            return [
                ("bookmyshow", "BookMyShow", "BookMyShow", "https://in.bookmyshow.com/"),
                ("district", "District", "District", "https://www.district.in/movies"),
                ("pvr-inox", "PVR INOX", "PVR INOX", "https://www.pvrcinemas.com/"),
            ]
        case .gb:
            return [
                ("odeon", "ODEON", "ODEON", "https://www.odeon.co.uk/"),
                ("vue", "Vue Cinemas", "Vue", "https://www.myvue.com/"),
                ("cineworld", "Cineworld", "Cineworld", "https://www.cineworld.co.uk/"),
            ]
        case .ca:
            return [
                ("cineplex", "Cineplex", "Cineplex", "https://www.cineplex.com/"),
                ("landmark", "Landmark Cinemas", "Landmark", "https://www.landmarkcinemas.com/"),
            ]
        case .au:
            return [
                ("event-au", "Event Cinemas", "Event", "https://www.eventcinemas.com.au/"),
                ("hoyts-au", "HOYTS", "HOYTS", "https://www.hoyts.com.au/"),
                ("village-au", "Village Cinemas", "Village", "https://villagecinemas.com.au/"),
            ]
        case .nz:
            return [
                ("event-nz", "Event Cinemas NZ", "Event NZ", "https://www.eventcinemas.co.nz/"),
                ("hoyts-nz", "HOYTS NZ", "HOYTS NZ", "https://www.hoyts.co.nz/"),
            ]
        case .ie:
            return [
                ("odeon-ie", "ODEON Ireland", "ODEON", "https://www.odeoncinemas.ie/"),
                ("omniplex", "Omniplex", "Omniplex", "https://www.omniplex.ie/"),
                ("cineworld-ie", "Cineworld Dublin", "Cineworld", "https://www.cineworld.ie/"),
            ]
        case .fr:
            return [
                ("pathe-fr", "Pathé", "Pathé", "https://www.pathe.fr/"),
                ("ugc-fr", "UGC", "UGC", "https://www.ugc.fr/"),
            ]
        case .de:
            return [
                ("cinemaxx", "CinemaxX", "CinemaxX", "https://www.cinemaxx.de/"),
                ("cinestar", "CineStar", "CineStar", "https://www.cinestar.de/"),
            ]
        case .es:
            return [
                ("cinesa", "Cinesa", "Cinesa", "https://www.cinesa.es/"),
                ("yelmo", "Cine Yelmo", "Yelmo", "https://www.yelmocines.es/"),
            ]
        case .it:
            return [
                ("uci-it", "UCI Cinemas", "UCI", "https://www.ucicinemas.it/"),
                ("thespace", "The Space Cinema", "The Space", "https://www.thespacecinema.it/"),
            ]
        case .nl:
            return [
                ("pathe-nl", "Pathé NL", "Pathé", "https://www.pathe.nl/"),
                ("vue-nl", "Vue NL", "Vue", "https://www.vuecinemas.nl/"),
            ]
        case .se:
            return [
                ("filmstaden", "Filmstaden", "Filmstaden", "https://www.filmstaden.se/"),
            ]
        case .jp:
            return [
                ("toho", "TOHO Cinemas", "TOHO", "https://www.tohotheater.jp/"),
            ]
        case .kr:
            return [
                ("cgv", "CGV", "CGV", "https://www.cgv.co.kr/"),
                ("megabox", "Megabox", "Megabox", "https://www.megabox.co.kr/"),
            ]
        case .sg:
            return [
                ("gv-sg", "Golden Village", "Golden Village", "https://www.gv.com.sg/"),
                ("shaw-sg", "Shaw Theatres", "Shaw", "https://www.shaw.sg/"),
            ]
        case .ae:
            return [
                ("vox-ae", "VOX Cinemas", "VOX", "https://uae.voxcinemas.com/"),
                ("reel-ae", "Reel Cinemas", "Reel", "https://reelcinemas.com/"),
            ]
        case .mx:
            return [
                ("cinepolis", "Cinépolis", "Cinépolis", "https://cinepolis.com/"),
                ("cinemex", "Cinemex", "Cinemex", "https://cinemex.com/"),
            ]
        case .br:
            return [
                ("ingresso", "Ingresso.com", "Ingresso", "https://www.ingresso.com/"),
                ("cinemark-br", "Cinemark Brasil", "Cinemark", "https://www.cinemark.com.br/"),
            ]
        case .za:
            return [
                ("sterkinekor", "Ster-Kinekor", "Ster-Kinekor", "https://www.sterkinekor.com/"),
                ("numetro", "Nu Metro", "Nu Metro", "https://numetro.co.za/"),
            ]
        case .global:
            return [
                ("fandango", "Fandango (US)", "Fandango", "https://www.fandango.com/"),
                ("bookmyshow", "BookMyShow (IN)", "BookMyShow", "https://in.bookmyshow.com/"),
                ("odeon", "ODEON (UK)", "ODEON", "https://www.odeon.co.uk/"),
            ]
        }
    }

    /// Hybrid theater links matching theCineMontage website:
    /// - Row 1 (primary): Google live local showtimes (`<Title> movie showtimes near me`)
    /// - Row 2 (secondary): Direct official cinema websites for the active country ($0 commission).
    static func buildLinks(title: String, region: TicketRegionCode) -> [TicketPartnerLink] {
        let cleanTitle = title.trimmingCharacters(in: .whitespacesAndNewlines)
        let query = "\(cleanTitle) movie showtimes near me"
        let encoded = query.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? cleanTitle
        let googleURL = URL(string: "https://www.google.com/search?q=\(encoded)")!

        let primaryLabel = region == .global ? "Search Local Showtimes" : "Search \(region.shortLabel) Showtimes"
        let primaryShort = region == .global ? "Local Showtimes" : "\(region.shortLabel) Showtimes"

        var out: [TicketPartnerLink] = [
            TicketPartnerLink(
                id: "google-\(region.rawValue.lowercased())",
                label: primaryLabel,
                shortLabel: primaryShort,
                url: googleURL,
                primary: true
            )
        ]

        for chain in chains(for: region) {
            if let url = URL(string: chain.url) {
                out.append(
                    TicketPartnerLink(
                        id: chain.id,
                        label: chain.label,
                        shortLabel: chain.shortLabel,
                        url: url,
                        primary: false
                    )
                )
            }
        }
        return out
    }
}

/// Reusable sleek Flag + Country Picker pill + native searchable sheet (matching Web CountryRegionPicker).
struct CountryRegionPickerButton: View {
    let selectedRegion: TicketRegionCode
    let counts: [TicketRegionCode: Int]
    let onSelect: (TicketRegionCode) -> Void

    @Environment(AppState.self) private var appState
    @State private var showPickerSheet = false
    @State private var searchText = ""

    private var activeCount: Int {
        counts[selectedRegion] ?? 0
    }

    private var sortedOptions: [TicketRegionCode] {
        let q = searchText.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let filtered = TicketRegionCode.allCases.filter { opt in
            if q.isEmpty { return true }
            return opt.label.lowercased().contains(q)
                || opt.shortLabel.lowercased().contains(q)
                || opt.rawValue.lowercased().contains(q)
        }
        return filtered.sorted { a, b in
            if a == selectedRegion { return true }
            if b == selectedRegion { return false }
            if a == .global { return false }
            if b == .global { return true }
            let ca = counts[a] ?? 0
            let cb = counts[b] ?? 0
            if (ca > 0) != (cb > 0) { return ca > 0 }
            return a.label < b.label
        }
    }

    var body: some View {
        Button {
            Haptics.light()
            searchText = ""
            showPickerSheet = true
        } label: {
            HStack(spacing: 6) {
                Text(selectedRegion.flag)
                    .font(.subheadline)
                Text(selectedRegion == .global ? "Global" : selectedRegion.label)
                    .font(.caption.weight(.heavy))
                    .foregroundStyle(CinemaTheme.textPrimary)
                    .lineLimit(1)
                if activeCount > 0 {
                    Text("\(activeCount)")
                        .font(.system(size: 10, weight: .black).monospacedDigit())
                        .foregroundStyle(CinemaTheme.goldText)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 2)
                        .background(CinemaTheme.gold.opacity(0.16), in: Capsule())
                        .overlay(Capsule().strokeBorder(CinemaTheme.goldText.opacity(0.35), lineWidth: 0.7))
                }
                Image(systemName: "chevron.down")
                    .font(.system(size: 10, weight: .bold))
                    .foregroundStyle(CinemaTheme.textMuted)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 7)
            .background(CinemaTheme.surface, in: Capsule())
            .overlay(Capsule().strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.9))
        }
        .buttonStyle(.plain)
        .sheet(isPresented: $showPickerSheet) {
            NavigationStack {
                List {
                    ForEach(sortedOptions) { opt in
                        let isSelected = opt == selectedRegion
                        let c = counts[opt] ?? 0
                        Button {
                            Haptics.light()
                            onSelect(opt)
                            showPickerSheet = false
                        } label: {
                            HStack(spacing: 12) {
                                Text(opt.flag)
                                    .font(.title3)
                                Text(opt.label)
                                    .font(.subheadline.weight(isSelected ? .bold : .medium))
                                    .foregroundStyle(isSelected ? CinemaTheme.goldText : CinemaTheme.textPrimary)
                                Spacer()
                                if c > 0 {
                                    Text("\(c)")
                                        .font(.caption2.weight(.heavy).monospacedDigit())
                                        .foregroundStyle(isSelected ? .black : CinemaTheme.textSecondary)
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 3)
                                        .background(
                                            isSelected ? CinemaTheme.gold : CinemaTheme.subtleFill,
                                            in: Capsule()
                                        )
                                } else {
                                    Text("Global")
                                        .font(.caption2)
                                        .foregroundStyle(CinemaTheme.textMuted)
                                }
                                if isSelected {
                                    Image(systemName: "checkmark")
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(CinemaTheme.goldText)
                                }
                            }
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .listRowBackground(CinemaTheme.surface)
                    }
                }
                .listStyle(.insetGrouped)
                .scrollContentBackground(.hidden)
                .background(CinemaTheme.background.ignoresSafeArea())
                .searchable(text: $searchText, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search country…")
                .navigationTitle("Theater Country")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done") { showPickerSheet = false }
                            .fontWeight(.bold)
                            .foregroundStyle(CinemaTheme.goldText)
                    }
                }
            }
            .presentationDetents([.medium, .large])
            .preferredColorScheme(appState.theme.colorScheme)
        }
    }
}
