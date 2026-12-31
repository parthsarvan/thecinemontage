import SwiftUI

struct ParsedEditorialReview {
    let headline: String?
    let deck: String?
    let bodyParagraphs: [String]
    let whatWorks: String?
    let whatDoesnt: String?
    let finalCall: String?

    var excerpt: String {
        if let deck, !deck.isEmpty { return deck }
        return bodyParagraphs.first ?? ""
    }

    static func safeFinalCall(rawFinalCall: String?, liveVerdictMessage: String) -> String {
        guard let raw = rawFinalCall?.trimmingCharacters(in: .whitespacesAndNewlines), !raw.isEmpty else {
            return liveVerdictMessage
        }
        // Strip leading "3.5 / 5 — " prefix if present
        let cleaned = raw.replacingOccurrences(
            of: #"^\d+(?:\.\d+)?\s*/\s*5\s*[—–\-:]\s*"#,
            with: "",
            options: .regularExpression
        ).trimmingCharacters(in: .whitespacesAndNewlines)

        let knownScaleTaglines: Set<String> = [
            "Go All Out — IMAX, Dolby, 3D or 4DX Only",
            "Grab Your Popcorn — Built for the Big Screen",
            "Theater or Couch — Works Great Either Way",
            "Skip the Ticket — Save It for Couch Night",
            "Hard Pass — Protect Your Two Hours",
            "Drop Everything — Binge in 4K on Your Biggest TV",
            "Clear Your Schedule — Big-Screen Binge Worthy",
            "Easy Weekend Watch — TV or Tablet Ready",
            "Watch Only If You're Out of Shows",
            "Leave It on the Shelf — Total Skip",
        ]
        if knownScaleTaglines.contains(cleaned) {
            return liveVerdictMessage
        }
        return cleaned.isEmpty ? liveVerdictMessage : cleaned
    }

    static func parse(_ raw: String) -> ParsedEditorialReview {
        let lines = raw
            .replacingOccurrences(of: "\r\n", with: "\n")
            .components(separatedBy: "\n")
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }

        guard !lines.isEmpty else {
            return ParsedEditorialReview(
                headline: nil,
                deck: nil,
                bodyParagraphs: [],
                whatWorks: nil,
                whatDoesnt: nil,
                finalCall: nil
            )
        }

        // Detect verdict section split
        var bodyLines: [String] = []
        var verdictLines: [String] = []
        var inVerdict = false

        for line in lines {
            let lower = line.lowercased()
            if !inVerdict && (
                lower.contains("verdict") && line.count < 60 ||
                lower.hasPrefix("• what works") ||
                lower.hasPrefix("- what works") ||
                lower.hasPrefix("what works:")
            ) {
                inVerdict = true
                if lower.contains("verdict") && !lower.contains("what works") {
                    continue
                }
            }
            if inVerdict {
                verdictLines.append(line)
            } else {
                bodyLines.append(line)
            }
        }

        var headline: String?
        var deck: String?
        var paragraphs = bodyLines

        if let first = paragraphs.first, paragraphs.count >= 2, first.count <= 130, !first.hasSuffix(".") {
            headline = paragraphs.removeFirst()
            if let second = paragraphs.first, paragraphs.count >= 2, second.count <= 200 {
                deck = paragraphs.removeFirst()
            }
        }

        var whatWorks: String?
        var whatDoesnt: String?
        var finalCall: String?

        for vLine in verdictLines {
            let cleaned = vLine
                .trimmingCharacters(in: CharacterSet(charactersIn: "•-* "))
                .trimmingCharacters(in: .whitespaces)
            let lower = cleaned.lowercased()
            if lower.hasPrefix("what works:") {
                whatWorks = String(cleaned.dropFirst("what works:".count)).trimmingCharacters(in: .whitespaces)
            } else if lower.hasPrefix("what doesn't:") || lower.hasPrefix("what doesn’t:") {
                let idx = cleaned.firstIndex(of: ":") ?? cleaned.startIndex
                whatDoesnt = String(cleaned[cleaned.index(after: idx)...]).trimmingCharacters(in: .whitespaces)
            } else if lower.hasPrefix("final call:") || lower.hasPrefix("final rating:") {
                let idx = cleaned.firstIndex(of: ":") ?? cleaned.startIndex
                finalCall = String(cleaned[cleaned.index(after: idx)...]).trimmingCharacters(in: .whitespaces)
            } else {
                paragraphs.append(vLine)
            }
        }

        return ParsedEditorialReview(
            headline: headline,
            deck: deck,
            bodyParagraphs: paragraphs,
            whatWorks: whatWorks,
            whatDoesnt: whatDoesnt,
            finalCall: finalCall
        )
    }
}

struct FoundersCutPreviewCard: View {
    let title: PublicTitleDTO
    let reviewText: String
    let onReadFull: () -> Void

    private var parsed: ParsedEditorialReview {
        ParsedEditorialReview.parse(reviewText)
    }

    var body: some View {
        Button {
            Haptics.light()
            onReadFull()
        } label: {
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 11) {
                    CachedAsyncImage(urlString: "https://thecinemontage.com/images/founders-sarvan-brothers.jpg") {
                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                            .fill(CinemaTheme.gold.opacity(0.2))
                            .overlay {
                                Text("SB")
                                    .font(.caption.weight(.black))
                                    .foregroundStyle(CinemaTheme.goldText)
                            }
                    }
                    .frame(width: 44, height: 44)
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                            .strokeBorder(CinemaTheme.gold.opacity(0.55), lineWidth: 1)
                    )

                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 6) {
                            Label(
                                title.isMultiSeasonSeries ? "OVERALL SERIES VERDICT" : "THE FOUNDER'S CUT",
                                systemImage: "rosette"
                            )
                                .font(.caption2.weight(.black))
                                .foregroundStyle(CinemaTheme.goldText)
                            Text(
                                title.formattedUpdatedDate.map { "• Published \($0)" }
                                    ?? "• The Sarvan Brothers"
                            )
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(CinemaTheme.textMuted)
                                .lineLimit(1)
                        }
                        Text("By The Sarvan Brothers • \(title.foundersCutVerdict.message)")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(title.foundersCutVerdict.tier.accentColor)
                            .lineLimit(1)
                    }
                    Spacer()

                    Text(CineScoring.format(title.foundersCutScore))
                        .font(.title3.weight(.black).monospacedDigit())
                        .foregroundStyle(title.foundersCutVerdict.tier.scoreBadgeText)
                        .frame(width: 44, height: 44)
                        .background(
                            title.foundersCutVerdict.tier.scoreBadgeFill,
                            in: RoundedRectangle(cornerRadius: 12, style: .continuous)
                        )
                }

                if let headline = parsed.headline {
                    Text(headline)
                        .font(.headline.weight(.black))
                        .foregroundStyle(CinemaTheme.textPrimary)
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                }

                if !parsed.excerpt.isEmpty {
                    Text(parsed.excerpt)
                        .font(.subheadline)
                        .foregroundStyle(CinemaTheme.textSecondary)
                        .lineLimit(3)
                        .multilineTextAlignment(.leading)
                        .lineSpacing(3)
                }

                HStack {
                    if let call = parsed.finalCall {
                        Text("✨ \(call)")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(CinemaTheme.goldText)
                            .lineLimit(1)
                    }
                    Spacer()
                    HStack(spacing: 4) {
                        Text("Go to Full Review")
                            .font(.caption.weight(.black))
                        Image(systemName: "arrow.right")
                            .font(.caption2.weight(.black))
                    }
                    .foregroundStyle(CinemaTheme.goldText)
                }
                .padding(.top, 4)
            }
            .padding(18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .cinemaCard(cornerRadius: 20, accentBorder: CinemaTheme.gold)
        }
        .buttonStyle(.plain)
    }
}

struct FoundersCutReaderSheet: View {
    let title: PublicTitleDTO
    let reviewText: String
    let onShareCard: () -> Void

    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss

    private var parsed: ParsedEditorialReview {
        ParsedEditorialReview.parse(reviewText)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    // Header Verdict Strip
                    HStack(spacing: 12) {
                        CachedAsyncImage(urlString: "https://thecinemontage.com/images/founders-sarvan-brothers.jpg") {
                            RoundedRectangle(cornerRadius: 14, style: .continuous)
                                .fill(CinemaTheme.gold.opacity(0.2))
                                .overlay {
                                    Text("SB")
                                        .font(.caption.weight(.black))
                                        .foregroundStyle(CinemaTheme.goldText)
                                }
                        }
                        .frame(width: 48, height: 48)
                        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: 14, style: .continuous)
                                .strokeBorder(CinemaTheme.gold.opacity(0.55), lineWidth: 1)
                        )

                        VStack(alignment: .leading, spacing: 3) {
                            Label(
                                title.isMultiSeasonSeries
                                    ? "THE FOUNDER'S CUT · OVERALL SERIES"
                                    : "THE FOUNDER'S CUT",
                                systemImage: "rosette"
                            )
                                .font(.caption2.weight(.black))
                                .foregroundStyle(CinemaTheme.goldText)
                            Text(title.title)
                                .font(.headline.weight(.black))
                                .foregroundStyle(CinemaTheme.textPrimary)
                            Text(
                                title.formattedUpdatedDate.map {
                                    "By The Sarvan Brothers • Published \($0)"
                                } ?? "By The Sarvan Brothers"
                            )
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(CinemaTheme.textMuted)
                                .lineLimit(1)
                            Text(title.foundersCutVerdict.message)
                                .font(.caption.weight(.bold))
                                .foregroundStyle(title.foundersCutVerdict.tier.accentColor)
                                .lineLimit(2)
                        }

                        Spacer(minLength: 4)

                        Text(CineScoring.format(title.foundersCutScore))
                            .font(.system(size: 24, weight: .black).monospacedDigit())
                            .foregroundStyle(title.foundersCutVerdict.tier.scoreBadgeText)
                            .frame(width: 52, height: 52)
                            .background(
                                title.foundersCutVerdict.tier.scoreBadgeFill,
                                in: RoundedRectangle(cornerRadius: 14, style: .continuous)
                            )
                    }
                    .padding(16)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .cinemaCard(cornerRadius: 18, accentBorder: CinemaTheme.goldText)

                    if let headline = parsed.headline {
                        Text(headline)
                            .font(.title2.weight(.black))
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    if let deck = parsed.deck {
                        Text(deck)
                            .font(.body.weight(.semibold))
                            .foregroundStyle(CinemaTheme.textPrimary.opacity(0.88))
                            .lineSpacing(4)
                    }

                    Divider().overlay(CinemaTheme.subtleBorder)

                    VStack(alignment: .leading, spacing: 15) {
                        ForEach(Array(parsed.bodyParagraphs.enumerated()), id: \.offset) { _, paragraph in
                            Text(paragraph)
                                .font(.body)
                                .foregroundStyle(CinemaTheme.textSecondary)
                                .lineSpacing(5)
                        }
                    }

                    // IGN-Style Scorecard Box
                    if parsed.whatWorks != nil || parsed.whatDoesnt != nil || parsed.finalCall != nil {
                        VStack(alignment: .leading, spacing: 12) {
                            Label(
                                title.isMultiSeasonSeries
                                    ? "THE FOUNDER'S CUT VERDICT (OVERALL SERIES)"
                                    : "THE FOUNDER'S CUT VERDICT",
                                systemImage: "sparkles"
                            )
                                .font(.caption.weight(.black))
                                .foregroundStyle(CinemaTheme.goldText)

                            if let works = parsed.whatWorks {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text("WHAT WORKS")
                                        .font(.caption2.weight(.black))
                                        .foregroundStyle(CinemaTheme.emeraldText)
                                    Text(works)
                                        .font(.subheadline)
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                        .lineSpacing(3)
                                }
                                .padding(12)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(CinemaTheme.emeraldText.opacity(0.11), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            }

                            if let doesnt = parsed.whatDoesnt {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text("WHAT DOESN'T")
                                        .font(.caption2.weight(.black))
                                        .foregroundStyle(CinemaTheme.dangerRed)
                                    Text(doesnt)
                                        .font(.subheadline)
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                        .lineSpacing(3)
                                }
                                .padding(12)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(CinemaTheme.dangerFill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            }

                            if parsed.finalCall != nil {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text("FINAL CALL")
                                        .font(.caption2.weight(.black))
                                        .foregroundStyle(CinemaTheme.goldText)
                                    Text("\(CineScoring.format(title.foundersCutScore)) / 5 — \(ParsedEditorialReview.safeFinalCall(rawFinalCall: parsed.finalCall, liveVerdictMessage: title.foundersCutVerdict.message))")
                                        .font(.subheadline.weight(.bold))
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                        .lineSpacing(3)
                                }
                                .padding(12)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(CinemaTheme.gold.opacity(0.14), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            }
                        }
                        .padding(16)
                        .cinemaCard(cornerRadius: 18, accentBorder: CinemaTheme.goldText)
                    }
                }
                .padding(20)
                .padding(.bottom, 24)
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .navigationTitle("The Founder's Cut")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button {
                        dismiss()
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                            onShareCard()
                        }
                    } label: {
                        Label("Card", systemImage: "photo.on.rectangle.angled")
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(CinemaTheme.goldText)
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                }
            }
        }
        .preferredColorScheme(appState.theme.colorScheme)
    }
}

// MARK: - Unified Season Review Reader Sheet (v1.5 — Matches Main Founder's Cut Format!)
struct SeasonReviewReaderSheet: View {
    let seriesTitle: String
    let seriesPosterUrl: String
    let seasons: [SeasonGuideDTO]
    @State var activeIndex: Int
    var onRateSeason: ((Int) -> Void)? = nil

    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss

    private var season: SeasonGuideDTO {
        seasons[min(max(0, activeIndex), max(0, seasons.count - 1))]
    }

    var body: some View {
        let upcoming = season.isUpcomingSeason
        let score = season.calibratedScore
        let verdict = score.map { CineScoring.verdict(for: $0, type: .tvSeries) }
        let parsed = season.hasWrittenReview ? ParsedEditorialReview.parse(season.review ?? "") : nil

        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    // Header Card
                    HStack(spacing: 14) {
                        CachedAsyncImage(urlString: season.posterUrl ?? seriesPosterUrl) {
                            RoundedRectangle(cornerRadius: 12).fill(CinemaTheme.elevated)
                        }
                        .frame(width: 62, height: 92)
                        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))

                        VStack(alignment: .leading, spacing: 5) {
                            Label("THE FOUNDER'S CUT", systemImage: "rosette")
                                .font(.caption2.weight(.black))
                                .foregroundStyle(CinemaTheme.goldText)
                            Text("\(seriesTitle) — \(season.name)")
                                .font(.headline.weight(.black))
                                .foregroundStyle(CinemaTheme.textPrimary)
                                .fixedSize(horizontal: false, vertical: true)
                            HStack(spacing: 6) {
                                if let eps = season.episodeCount {
                                    Text("\(eps) \(eps == 1 ? "ep" : "eps")")
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(CinemaTheme.goldText)
                                }
                                if let air = season.formattedFullAirDate {
                                    Text(upcoming ? "• Premieres \(air)" : "• \(air)")
                                        .font(.caption)
                                        .foregroundStyle(CinemaTheme.textMuted)
                                } else if upcoming {
                                    Text("Release date TBA")
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(CinemaTheme.goldText)
                                }
                            }
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(14)
                    .cinemaCard(cornerRadius: 18, accentBorder: CinemaTheme.goldText.opacity(0.5))

                    // 3-Perspective Season Scoreboard OR Coming Soon Banner
                    if let score, let verdict {
                        VStack(alignment: .leading, spacing: 12) {
                            HStack(spacing: 12) {
                                Text(CineScoring.format(score))
                                    .font(.title2.weight(.black).monospacedDigit())
                                    .foregroundStyle(verdict.tier.scoreBadgeText)
                                    .frame(width: 52, height: 52)
                                    .background(verdict.tier.scoreBadgeFill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))

                                VStack(alignment: .leading, spacing: 3) {
                                    Text("FOUNDER'S CUT • SEASON \(season.seasonNumber)")
                                        .font(.caption2.weight(.black))
                                        .foregroundStyle(CinemaTheme.goldText)
                                    Text(verdict.message)
                                        .font(.subheadline.weight(.bold))
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                }
                                Spacer(minLength: 0)
                            }

                            // Approved Critics & The Room per-season consensus strip
                            HStack(spacing: 8) {
                                let cScore = season.calibratedCriticScore
                                let cVerdict = cScore.map { CineScoring.verdict(for: $0, type: .tvSeries) }
                                HStack(spacing: 6) {
                                    Image(systemName: "star.fill")
                                        .font(.caption2.weight(.bold))
                                        .foregroundStyle(CinemaTheme.purpleAccent)
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text("CRITICS")
                                            .font(.system(size: 9, weight: .black))
                                            .foregroundStyle(CinemaTheme.purpleAccent)
                                        Text(
                                            cScore != nil
                                                ? "\(CineScoring.format(cScore!))/5 (\(season.criticCount))"
                                                : "No reviews"
                                        )
                                        .font(.caption2.weight(.bold).monospacedDigit())
                                        .foregroundStyle(cVerdict?.tier.accentColor ?? CinemaTheme.textMuted)
                                    }
                                    Spacer(minLength: 0)
                                }
                                .padding(.horizontal, 10)
                                .padding(.vertical, 8)
                                .background(CinemaTheme.purpleAccent.opacity(0.1), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                                        .strokeBorder(CinemaTheme.purpleAccent.opacity(0.28), lineWidth: 0.8)
                                )

                                let rScore = season.calibratedRoomScore
                                let rVerdict = rScore.map { CineScoring.verdict(for: $0, type: .tvSeries) }
                                HStack(spacing: 6) {
                                    Image(systemName: "person.2.fill")
                                        .font(.caption2.weight(.bold))
                                        .foregroundStyle(CinemaTheme.indigo)
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text("THE ROOM")
                                            .font(.system(size: 9, weight: .black))
                                            .foregroundStyle(CinemaTheme.indigo)
                                        Text(
                                            rScore != nil
                                                ? "\(CineScoring.format(rScore!))/5 (\(season.roomCount))"
                                                : "No reviews"
                                        )
                                        .font(.caption2.weight(.bold).monospacedDigit())
                                        .foregroundStyle(rVerdict?.tier.accentColor ?? CinemaTheme.textMuted)
                                    }
                                    Spacer(minLength: 0)
                                }
                                .padding(.horizontal, 10)
                                .padding(.vertical, 8)
                                .background(CinemaTheme.indigo.opacity(0.1), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                                        .strokeBorder(CinemaTheme.indigo.opacity(0.28), lineWidth: 0.8)
                                )
                            }
                        }
                        .padding(14)
                        .cinemaCard(cornerRadius: 16, accentBorder: verdict.tier.badgeBorder)
                    } else if upcoming {
                        VStack(alignment: .leading, spacing: 10) {
                            HStack(spacing: 10) {
                                Image(systemName: "calendar.badge.clock")
                                    .foregroundStyle(CinemaTheme.goldText)
                                Text("Coming Soon — Founder's Cut & The Room unlock on premiere day. Approved Critics can post early press-screening reviews.")
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(CinemaTheme.goldText)
                            }
                            if let cScore = season.calibratedCriticScore, season.criticCount > 0 {
                                let cv = CineScoring.verdict(for: cScore, type: .tvSeries)
                                HStack(spacing: 8) {
                                    Image(systemName: "star.fill")
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(CinemaTheme.purpleAccent)
                                    Text("Early Critics: \(CineScoring.format(cScore))/5 (\(season.criticCount)) • \(cv.shortTag)")
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(CinemaTheme.purpleAccent)
                                }
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(CinemaTheme.purpleAccent.opacity(0.14), in: Capsule())
                            }
                        }
                        .padding(14)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(CinemaTheme.gold.opacity(0.12), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    } else {
                        Text(
                            season.isBrandNewSeason
                                ? "Freshly released — Season score & review calibrating soon."
                                : "Written season review coming soon."
                        )
                        .font(.caption)
                        .foregroundStyle(CinemaTheme.textMuted)
                        .padding(14)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    }

                    // Rate This Season CTA (available on aired seasons, or early for Approved Critics)
                    if let onRateSeason, (!upcoming || appState.user?.isApprovedCritic == true) {
                        let isCritic = appState.user?.isApprovedCritic == true
                        Button {
                            Haptics.light()
                            let targetSeason = season.seasonNumber
                            dismiss()
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                                onRateSeason(targetSeason)
                            }
                        } label: {
                            HStack(spacing: 7) {
                                Image(systemName: isCritic ? "star.fill" : "plus.circle.fill")
                                    .font(.caption.weight(.black))
                                Text(
                                    upcoming && isCritic
                                        ? "Post Early Critic Review for \(season.name)"
                                        : (isCritic ? "Rate \(season.name) as Critic" : "Rate \(season.name) in The Room")
                                )
                                .font(.caption.weight(.black))
                            }
                            .foregroundStyle(isCritic ? .white : .black)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 11)
                            .background(
                                isCritic ? CinemaTheme.purpleAccent : CinemaTheme.gold,
                                in: Capsule()
                            )
                        }
                        .buttonStyle(.plain)
                    }

                    // Unified Written Season Review
                    if let parsed {
                        if let headline = parsed.headline {
                            Text(headline)
                                .font(.title3.weight(.black))
                                .foregroundStyle(CinemaTheme.textPrimary)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        if let deck = parsed.deck {
                            Text(deck)
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(CinemaTheme.textPrimary.opacity(0.9))
                                .lineSpacing(4)
                        }

                        VStack(alignment: .leading, spacing: 14) {
                            ForEach(Array(parsed.bodyParagraphs.enumerated()), id: \.offset) { _, p in
                                Text(p)
                                    .font(.subheadline)
                                    .foregroundStyle(CinemaTheme.textSecondary)
                                    .lineSpacing(5)
                            }
                        }

                        // Signature Verdict Scorecard
                        if parsed.whatWorks != nil || parsed.whatDoesnt != nil || verdict != nil {
                            VStack(alignment: .leading, spacing: 12) {
                                Label("THE FOUNDER'S CUT VERDICT — \(season.name.uppercased())", systemImage: "sparkles")
                                    .font(.caption2.weight(.black))
                                    .foregroundStyle(CinemaTheme.goldText)

                                if let works = parsed.whatWorks {
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text("WHAT WORKS")
                                            .font(.caption2.weight(.black))
                                            .foregroundStyle(CinemaTheme.emeraldText)
                                        Text(works)
                                            .font(.subheadline)
                                            .foregroundStyle(CinemaTheme.textPrimary)
                                    }
                                    .padding(12)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .background(CinemaTheme.emeraldText.opacity(0.11), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                                }

                                if let doesnt = parsed.whatDoesnt {
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text("WHAT DOESN'T")
                                            .font(.caption2.weight(.black))
                                            .foregroundStyle(CinemaTheme.dangerRed)
                                        Text(doesnt)
                                            .font(.subheadline)
                                            .foregroundStyle(CinemaTheme.textPrimary)
                                    }
                                    .padding(12)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .background(CinemaTheme.dangerFill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                                }

                                if let score, let verdict {
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text("FINAL CALL")
                                            .font(.caption2.weight(.black))
                                            .foregroundStyle(CinemaTheme.goldText)
                                        Text("\(CineScoring.format(score)) / 5 — \(ParsedEditorialReview.safeFinalCall(rawFinalCall: parsed.finalCall, liveVerdictMessage: verdict.message))")
                                            .font(.subheadline.weight(.bold))
                                            .foregroundStyle(CinemaTheme.textPrimary)
                                    }
                                    .padding(12)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .background(CinemaTheme.gold.opacity(0.14), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                                }
                            }
                            .padding(16)
                            .cinemaCard(cornerRadius: 18, accentBorder: CinemaTheme.goldText)
                        }
                    }

                    // Official Season Synopsis
                    if let overview = season.overview?.trimmingCharacters(in: .whitespacesAndNewlines),
                       !overview.isEmpty {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("OFFICIAL SEASON SYNOPSIS")
                                .font(.caption2.weight(.heavy))
                                .foregroundStyle(CinemaTheme.textMuted)
                            Text(overview)
                                .font(.footnote)
                                .foregroundStyle(CinemaTheme.textSecondary)
                                .lineSpacing(4)
                        }
                        .padding(.top, 6)
                    }
                }
                .padding(18)
                .padding(.bottom, 24)
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .navigationTitle(season.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if seasons.count > 1 {
                    ToolbarItem(placement: .topBarLeading) {
                        HStack(spacing: 12) {
                            Button {
                                Haptics.selection()
                                if activeIndex > 0 { activeIndex -= 1 }
                            } label: {
                                Image(systemName: "chevron.left")
                                    .font(.subheadline.weight(.bold))
                            }
                            .disabled(activeIndex <= 0)

                            Button {
                                Haptics.selection()
                                if activeIndex < seasons.count - 1 { activeIndex += 1 }
                            } label: {
                                Image(systemName: "chevron.right")
                                    .font(.subheadline.weight(.bold))
                            }
                            .disabled(activeIndex >= seasons.count - 1)
                        }
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                }
            }
        }
        .preferredColorScheme(appState.theme.colorScheme)
    }
}

// MARK: - Interactive Cast Actor Profile & CineMontage Filmography Sheet (v1.5)
struct CastActorProfileSheet: View {
    let actor: CastDetailDTO
    let titleName: String
    let titleSlug: String
    let releaseDate: String?
    let releaseYear: Int
    let onSelectTitle: (PublicTitleDTO) -> Void

    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss

    @State private var loading = true
    @State private var person: CastPersonProfileDTO?
    @State private var otherTitles: [PublicTitleDTO] = []
    @State private var bioExpanded = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    // Actor Header
                    HStack(spacing: 14) {
                        CachedAsyncImage(urlString: actor.profileUrl ?? person?.profileUrl) {
                            ZStack {
                                CinemaTheme.elevated
                                Text(actor.initials)
                                    .font(.title3.weight(.black))
                                    .foregroundStyle(CinemaTheme.textMuted)
                            }
                        }
                        .frame(width: 72, height: 96)
                        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))

                        VStack(alignment: .leading, spacing: 5) {
                            Text(actor.name)
                                .font(.title3.weight(.black))
                                .foregroundStyle(CinemaTheme.textPrimary)

                            if let char = actor.character, !char.isEmpty {
                                Text("as \(char) in \(titleName)")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(CinemaTheme.goldText)
                            }

                            if let p = person {
                                HStack(spacing: 8) {
                                    if let age = p.age {
                                        Label(
                                            p.isDeceased ? "Lived to \(age)" : "Age \(age)",
                                            systemImage: "calendar"
                                        )
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(CinemaTheme.textPrimary)

                                        if let atRel = p.ageAtRelease, abs(age - atRel) >= 2 {
                                            Text("(\(atRel) at release)")
                                                .font(.caption)
                                                .foregroundStyle(CinemaTheme.textMuted)
                                        }
                                    }
                                }

                                if let bday = p.formattedBirthday {
                                    Text("Born \(bday)")
                                        .font(.caption2)
                                        .foregroundStyle(CinemaTheme.textMuted)
                                }
                            }
                        }
                        Spacer(minLength: 0)
                    }

                    if loading {
                        HStack(spacing: 10) {
                            ProgressView().tint(CinemaTheme.goldText)
                            Text("Loading actor profile…")
                                .font(.caption)
                                .foregroundStyle(CinemaTheme.textMuted)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 24)
                    } else {
                        if let place = person?.placeOfBirth, !place.isEmpty {
                            Label(place, systemImage: "mappin.and.ellipse")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(CinemaTheme.textSecondary)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 6)
                                .background(CinemaTheme.subtleFill, in: Capsule())
                        }

                        if let bio = person?.biography?.trimmingCharacters(in: .whitespacesAndNewlines), !bio.isEmpty {
                            let isLongBio = bio.count > 260
                            VStack(alignment: .leading, spacing: 6) {
                                Text(bio)
                                    .font(.subheadline)
                                    .foregroundStyle(CinemaTheme.textSecondary)
                                    .lineSpacing(4)
                                    .lineLimit(bioExpanded || !isLongBio ? nil : 5)
                                    .fixedSize(horizontal: false, vertical: true)

                                if isLongBio {
                                    Button {
                                        Haptics.selection()
                                        withAnimation(.easeInOut(duration: 0.2)) {
                                            bioExpanded.toggle()
                                        }
                                    } label: {
                                        Text(bioExpanded ? "Show less" : "Read full biography")
                                            .font(.caption.weight(.bold))
                                            .foregroundStyle(CinemaTheme.goldText)
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                        }

                        Divider().overlay(CinemaTheme.subtleBorder)

                        // Also on theCineMontage
                        VStack(alignment: .leading, spacing: 12) {
                            Label("ALSO ON THECINEMONTAGE (\(otherTitles.count))", systemImage: "sparkles")
                                .font(.caption.weight(.black))
                                .foregroundStyle(CinemaTheme.goldText)

                            if otherTitles.isEmpty {
                                Text("No other titles featuring \(actor.name) in the catalog yet.")
                                    .font(.caption)
                                    .foregroundStyle(CinemaTheme.textMuted)
                                    .padding(14)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                            } else {
                                ForEach(otherTitles) { item in
                                    Button {
                                        Haptics.light()
                                        dismiss()
                                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                                            onSelectTitle(item)
                                        }
                                    } label: {
                                        HStack(spacing: 12) {
                                            CachedAsyncImage(urlString: item.posterUrl) {
                                                RoundedRectangle(cornerRadius: 8).fill(CinemaTheme.elevated)
                                            }
                                            .frame(width: 44, height: 64)
                                            .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))

                                            VStack(alignment: .leading, spacing: 4) {
                                                Text(item.title)
                                                    .font(.subheadline.weight(.bold))
                                                    .foregroundStyle(CinemaTheme.textPrimary)
                                                    .lineLimit(1)
                                                Text("\(item.type.displayName) • \(String(item.releaseYear))")
                                                    .font(.caption2)
                                                    .foregroundStyle(CinemaTheme.textMuted)
                                                if !item.isUpcomingRelease {
                                                    if item.hasFoundersCutScore {
                                                        let t = item.foundersCutVerdict.tier
                                                        Text("\(CineScoring.format(item.foundersCutScore))/5 • \(item.foundersCutVerdict.shortTag)")
                                                            .font(.caption2.weight(.black))
                                                            .foregroundStyle(t.scoreBadgeText)
                                                            .padding(.horizontal, 7)
                                                            .padding(.vertical, 3)
                                                            .background(t.scoreBadgeFill, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                                                    } else if let cScore = item.criticScore, let cVerdict = item.criticVerdict {
                                                        Text("★ \(CineScoring.format(cScore))/5 • \(cVerdict.shortTag)")
                                                            .font(.caption2.weight(.black))
                                                            .foregroundStyle(.white)
                                                            .padding(.horizontal, 7)
                                                            .padding(.vertical, 3)
                                                            .background(CinemaTheme.purpleAccent, in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                                                    }
                                                }
                                            }
                                            Spacer()
                                            Image(systemName: "chevron.right")
                                                .font(.caption.weight(.bold))
                                                .foregroundStyle(CinemaTheme.textMuted)
                                        }
                                        .padding(10)
                                        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                                        .overlay(
                                            RoundedRectangle(cornerRadius: 14, style: .continuous)
                                                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 0.8)
                                        )
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                        }
                    }
                }
                .padding(18)
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .navigationTitle("Actor Profile")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(CinemaTheme.textPrimary)
                }
            }
        }
        .preferredColorScheme(appState.theme.colorScheme)
        .task {
            loading = true
            defer { loading = false }
            if let res = try? await APIClient.shared.fetchCastProfile(
                personId: actor.tmdbPersonId,
                name: actor.name,
                releaseDate: releaseDate,
                releaseYear: releaseYear,
                excludeSlug: titleSlug
            ) {
                self.person = res.person
                self.otherTitles = res.titles
            }
        }
    }
}
