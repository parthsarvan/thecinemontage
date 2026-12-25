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
                HStack(spacing: 10) {
                    Text(CineScoring.format(title.foundersCutScore))
                        .font(.title3.weight(.black).monospacedDigit())
                        .foregroundStyle(title.foundersCutVerdict.tier.scoreBadgeText)
                        .frame(width: 44, height: 44)
                        .background(
                            title.foundersCutVerdict.tier.scoreBadgeFill,
                            in: RoundedRectangle(cornerRadius: 12, style: .continuous)
                        )

                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 6) {
                            Label("THE FOUNDER'S CUT", systemImage: "rosette")
                                .font(.caption2.weight(.black))
                                .foregroundStyle(CinemaTheme.goldText)
                            Text("• The Sarvan Brothers")
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(CinemaTheme.textMuted)
                        }
                        Text(title.foundersCutVerdict.message)
                            .font(.caption.weight(.bold))
                            .foregroundStyle(title.foundersCutVerdict.tier.accentColor)
                            .lineLimit(1)
                    }
                    Spacer()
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
                    HStack(spacing: 14) {
                        Text(CineScoring.format(title.foundersCutScore))
                            .font(.system(size: 30, weight: .black).monospacedDigit())
                            .foregroundStyle(title.foundersCutVerdict.tier.scoreBadgeText)
                            .frame(width: 60, height: 60)
                            .background(
                                title.foundersCutVerdict.tier.scoreBadgeFill,
                                in: RoundedRectangle(cornerRadius: 16, style: .continuous)
                            )

                        VStack(alignment: .leading, spacing: 4) {
                            Label("THE FOUNDER'S CUT", systemImage: "rosette")
                                .font(.caption2.weight(.black))
                                .foregroundStyle(CinemaTheme.goldText)
                            Text(title.title)
                                .font(.headline.weight(.black))
                                .foregroundStyle(CinemaTheme.textPrimary)
                            Text(title.foundersCutVerdict.message)
                                .font(.caption.weight(.bold))
                                .foregroundStyle(title.foundersCutVerdict.tier.accentColor)
                        }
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
                            Label("THE FOUNDER'S CUT VERDICT", systemImage: "sparkles")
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

                            if let call = parsed.finalCall {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text("FINAL CALL")
                                        .font(.caption2.weight(.black))
                                        .foregroundStyle(CinemaTheme.goldText)
                                    Text(call)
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
