import SwiftUI

struct CriticsDirectoryView: View {
    @Environment(AppState.self) private var appState
    @Environment(\.openURL) private var openURL

    enum SortOption: String, CaseIterable, Identifiable {
        case joinOrder = "Join Order (#1 First)"
        case mostReviews = "Most Verdicts"
        case az = "Name (A–Z)"
        var id: String { rawValue }
    }

    @State private var critics: [PublicCriticDTO] = []
    @State private var isLoading = true
    @State private var errorMessage: String?
    @State private var searchText = ""
    @State private var sortBy: SortOption = .joinOrder
    @State private var selectedMemberId: String?
    @State private var showCodeOfConduct = false

    private var filteredCritics: [PublicCriticDTO] {
        let q = searchText.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let matched = q.isEmpty ? critics : critics.filter { c in
            c.name.lowercased().contains(q)
                || c.publication.lowercased().contains(q)
        }
        switch sortBy {
        case .joinOrder:
            return matched.sorted { $0.joinOrder < $1.joinOrder }
        case .mostReviews:
            return matched.sorted {
                $0.reviewCount != $1.reviewCount
                    ? $0.reviewCount > $1.reviewCount
                    : $0.joinOrder < $1.joinOrder
            }
        case .az:
            return matched.sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
        }
    }

    private var totalCriticReviews: Int {
        critics.reduce(0) { $0 + $1.reviewCount }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    heroHeader

                    // Search & Sort Controls
                    if !critics.isEmpty {
                        VStack(spacing: 10) {
                            HStack(spacing: 8) {
                                Image(systemName: "magnifyingglass")
                                    .font(.footnote.weight(.semibold))
                                    .foregroundStyle(CinemaTheme.textMuted)
                                TextField("Search critic or publication…", text: $searchText)
                                    .font(.subheadline)
                                    .foregroundStyle(CinemaTheme.textPrimary)
                                    .autocorrectionDisabled()
                                if !searchText.isEmpty {
                                    Button {
                                        searchText = ""
                                    } label: {
                                        Image(systemName: "xmark.circle.fill")
                                            .foregroundStyle(CinemaTheme.textMuted)
                                    }
                                }
                            }
                            .padding(.horizontal, 14)
                            .padding(.vertical, 10)
                            .background(CinemaTheme.surface, in: Capsule())
                            .overlay(Capsule().stroke(CinemaTheme.subtleBorder, lineWidth: 1))

                            HStack {
                                HStack(spacing: 6) {
                                    Capsule().fill(CinemaTheme.purpleAccent).frame(width: 4, height: 18)
                                    Text("Accredited Roster")
                                        .font(.headline.weight(.black))
                                        .foregroundStyle(CinemaTheme.textPrimary)
                                    Text("\(filteredCritics.count)")
                                        .font(.caption.weight(.bold).monospacedDigit())
                                        .foregroundStyle(CinemaTheme.purpleAccent)
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 2.5)
                                        .background(CinemaTheme.purpleAccent.opacity(0.16), in: Capsule())
                                }
                                Spacer()
                                Menu {
                                    ForEach(SortOption.allCases) { opt in
                                        Button {
                                            sortBy = opt
                                        } label: {
                                            if sortBy == opt {
                                                Label(opt.rawValue, systemImage: "checkmark")
                                            } else {
                                                Text(opt.rawValue)
                                            }
                                        }
                                    }
                                } label: {
                                    HStack(spacing: 4) {
                                        Image(systemName: "arrow.up.arrow.down")
                                        Text(sortBy == .joinOrder ? "#1 First" : sortBy.rawValue)
                                    }
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(CinemaTheme.textSecondary)
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 6)
                                    .background(CinemaTheme.surface, in: Capsule())
                                    .overlay(Capsule().stroke(CinemaTheme.subtleBorder, lineWidth: 1))
                                }
                            }
                        }
                    }

                    if isLoading && critics.isEmpty {
                        HStack {
                            Spacer()
                            ProgressView().tint(CinemaTheme.purpleAccent)
                            Spacer()
                        }
                        .padding(.vertical, 36)
                    } else if let errorMessage, critics.isEmpty {
                        VStack(spacing: 10) {
                            Text(errorMessage)
                                .font(.footnote)
                                .foregroundStyle(CinemaTheme.dangerRed)
                            Button("Retry") {
                                Task { await loadCritics() }
                            }
                            .font(.caption.weight(.bold))
                            .foregroundStyle(CinemaTheme.goldText)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(24)
                    } else if filteredCritics.isEmpty {
                        Text(critics.isEmpty ? "Founding Critics panel is open — apply inside Account!" : "No critics matched \"\(searchText)\".")
                            .font(.subheadline)
                            .foregroundStyle(CinemaTheme.textMuted)
                            .frame(maxWidth: .infinity, alignment: .center)
                            .padding(.vertical, 28)
                    } else {
                        LazyVGrid(
                            columns: [GridItem(.adaptive(minimum: 290, maximum: 500), spacing: 12)],
                            spacing: 12
                        ) {
                            ForEach(filteredCritics) { critic in
                                criticCard(critic)
                            }
                        }
                    }

                    // Recruiting Footer Banner
                    VStack(alignment: .leading, spacing: 10) {
                        Text("FREE · MERIT-BASED · ZERO ADS")
                            .font(.caption2.weight(.black))
                            .foregroundStyle(CinemaTheme.purpleAccent)
                        Text("Publish film or TV reviews? Join our Founding Critics panel.")
                            .font(.headline.weight(.black))
                            .foregroundStyle(CinemaTheme.textPrimary)
                        Text("Get your ★ Critic badge, publication credit on every review, early press-screening review access, per-season TV ratings, and 1-click HD Verdict Cards.")
                            .font(.footnote)
                            .foregroundStyle(CinemaTheme.textSecondary)
                            .lineSpacing(3)

                        Button {
                            Haptics.light()
                            if appState.user == nil {
                                appState.presentAuth(.register)
                            } else {
                                appState.showAccountSheet = true
                            }
                        } label: {
                            HStack(spacing: 6) {
                                Text("Apply in Account")
                                Image(systemName: "arrow.right")
                            }
                            .font(.subheadline.weight(.black))
                            .foregroundStyle(.black)
                            .padding(.horizontal, 18)
                            .padding(.vertical, 10)
                            .background(CinemaTheme.gold, in: Capsule())
                        }
                        .padding(.top, 2)
                    }
                    .padding(18)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .cinemaCard(cornerRadius: 20, accentBorder: CinemaTheme.purpleAccent.opacity(0.6))
                }
                .padding(.horizontal, 16)
                .padding(.top, 10)
                .padding(.bottom, 32)
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .navigationTitle("")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    SearchToolbarButton()
                }
            }
            .refreshable {
                await loadCritics()
            }
            .task {
                await loadCritics()
            }
            .navigationDestination(item: $selectedMemberId) { id in
                MemberProfileView(memberId: id)
            }
            .sheet(isPresented: $showCodeOfConduct) {
                CriticsCodeOfConductSheet()
            }
        }
    }

    private var heroHeader: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label("APPROVED CRITICS PANEL", systemImage: "star.fill")
                .font(.caption2.weight(.black))
                .foregroundStyle(CinemaTheme.purpleAccent)
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(CinemaTheme.purpleAccent.opacity(0.16), in: Capsule())

            Text("Founding Approved Critics")
                .font(.title.weight(.black))
                .foregroundStyle(CinemaTheme.textPrimary)

            Text("Independent film & TV critics powering theCineMontage's dedicated Critics Score — listed in Founding join order, isolated from review-bombing, 100% ad-free, and unlocked early for press screenings.")
                .font(.footnote)
                .foregroundStyle(CinemaTheme.textSecondary)
                .lineSpacing(3)

            Text("We spotlight each critic's own independent publication, website, YouTube channel, podcast, and social profiles — sending readers straight to their home rather than third-party aggregators.")
                .font(.caption)
                .foregroundStyle(CinemaTheme.textMuted)
                .lineSpacing(2.5)

            HStack(spacing: 8) {
                statChip(icon: "star.fill", color: CinemaTheme.purpleAccent, text: "\(critics.count) \(critics.count == 1 ? "Critic" : "Critics")")
                statChip(icon: "text.quote", color: CinemaTheme.goldText, text: "\(totalCriticReviews) Verdicts")
            }

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    Button {
                        Haptics.light()
                        if appState.user == nil {
                            appState.presentAuth(.register)
                        } else {
                            appState.showAccountSheet = true
                        }
                    } label: {
                        Label("Apply as a Critic", systemImage: "star.fill")
                            .font(.caption.weight(.black))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 9)
                            .background(CinemaTheme.purpleAccent, in: Capsule())
                    }

                    Button {
                        Haptics.light()
                        if let url = URL(string: "https://thecinemontage.com/methodology") {
                            openURL(url)
                        }
                    } label: {
                        Label("Methodology & Charter", systemImage: "checkmark.shield.fill")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .padding(.horizontal, 13)
                            .padding(.vertical, 9)
                            .background(CinemaTheme.subtleFill, in: Capsule())
                            .overlay(Capsule().stroke(CinemaTheme.subtleBorder, lineWidth: 1))
                    }

                    Button {
                        Haptics.light()
                        showCodeOfConduct = true
                    } label: {
                        Label("Code of Conduct", systemImage: "scale.3d")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(CinemaTheme.textPrimary)
                            .padding(.horizontal, 13)
                            .padding(.vertical, 9)
                            .background(CinemaTheme.subtleFill, in: Capsule())
                            .overlay(Capsule().stroke(CinemaTheme.subtleBorder, lineWidth: 1))
                    }
                }
            }
            .padding(.top, 2)
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cinemaCard(cornerRadius: 22, accentBorder: CinemaTheme.purpleAccent)
    }

    private func statChip(icon: String, color: Color, text: String) -> some View {
        Label(text, systemImage: icon)
            .font(.caption2.weight(.bold))
            .foregroundStyle(CinemaTheme.textPrimary)
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(CinemaTheme.subtleFill, in: Capsule())
            .overlay(Capsule().stroke(CinemaTheme.subtleBorder, lineWidth: 1))
    }

    private func criticCard(_ critic: PublicCriticDTO) -> some View {
        VStack(alignment: .leading, spacing: 11) {
            HStack(alignment: .top, spacing: 10) {
                Button {
                    Haptics.light()
                    selectedMemberId = critic.id
                } label: {
                    HStack(spacing: 10) {
                        UserAvatarView(
                            name: critic.name,
                            avatarURL: critic.resolvedAvatarURL,
                            size: 42,
                            cornerRadius: 12,
                            isCritic: true,
                            ringColor: CinemaTheme.purpleAccent.opacity(0.45)
                        )
                        VStack(alignment: .leading, spacing: 2) {
                            HStack(spacing: 4) {
                                Text(critic.name)
                                    .font(.subheadline.weight(.black))
                                    .foregroundStyle(CinemaTheme.textPrimary)
                                    .lineLimit(1)
                                Image(systemName: "star.fill")
                                    .font(.system(size: 10))
                                    .foregroundStyle(CinemaTheme.purpleAccent)
                            }
                            Text(critic.publication)
                                .font(.caption.weight(.bold))
                                .foregroundStyle(CinemaTheme.goldText)
                                .lineLimit(1)
                        }
                    }
                }
                .buttonStyle(.plain)

                Spacer(minLength: 4)

                Text("#\(critic.joinOrder)")
                    .font(.caption2.weight(.black).monospacedDigit())
                    .foregroundStyle(CinemaTheme.purpleAccent)
                    .padding(.horizontal, 7)
                    .padding(.vertical, 3)
                    .background(CinemaTheme.purpleAccent.opacity(0.15), in: RoundedRectangle(cornerRadius: 7, style: .continuous))
            }

            if !critic.portfolioUrls.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach(critic.portfolioUrls, id: \.self) { urlStr in
                            if let url = URL(string: urlStr) {
                                Button {
                                    Haptics.light()
                                    openURL(CineReferralUTM.append(to: url))
                                } label: {
                                    HStack(spacing: 4) {
                                        Text(shortHostLabel(url))
                                        Image(systemName: "arrow.up.right")
                                            .font(.system(size: 9, weight: .bold))
                                    }
                                    .font(.system(size: 10.5, weight: .bold))
                                    .foregroundStyle(CinemaTheme.purpleAccent)
                                    .padding(.horizontal, 9)
                                    .padding(.vertical, 4)
                                    .background(CinemaTheme.purpleAccent.opacity(0.12), in: Capsule())
                                    .overlay(Capsule().stroke(CinemaTheme.purpleAccent.opacity(0.3), lineWidth: 0.8))
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
            }

            Spacer(minLength: 4)

            Divider().overlay(CinemaTheme.subtleBorder)

            HStack {
                HStack(spacing: 6) {
                    Text("\(critic.reviewCount) \(critic.reviewCount == 1 ? "review" : "reviews")")
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(CinemaTheme.textSecondary)
                    if let avg = critic.avgScore {
                        Text("· Avg \(CineScoring.format(avg))/5")
                            .font(.caption2.weight(.bold))
                            .foregroundStyle(CinemaTheme.goldText)
                    }
                }
                Spacer()
                Button {
                    Haptics.light()
                    selectedMemberId = critic.id
                } label: {
                    HStack(spacing: 3) {
                        Text("View Reviews")
                        Image(systemName: "arrow.right")
                    }
                    .font(.caption2.weight(.black))
                    .foregroundStyle(CinemaTheme.goldText)
                }
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, minHeight: 176, maxHeight: .infinity, alignment: .topLeading)
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .strokeBorder(CinemaTheme.purpleAccent.opacity(0.28), lineWidth: 1)
        )
    }

    private func shortHostLabel(_ url: URL) -> String {
        let host = (url.host ?? "").replacingOccurrences(of: "www.", with: "")
        if host.contains("youtube.com") || host.contains("youtu.be") { return "YouTube" }
        if host.contains("rottentomatoes.com") { return "Rotten Tomatoes" }
        if host.contains("letterboxd.com") { return "Letterboxd" }
        if host.contains("substack.com") { return "Substack" }
        if host.contains("linktr.ee") { return "Linktree" }
        if host.contains("imdb.com") { return "IMDb" }
        return host.isEmpty ? "Website" : host
    }

    private func loadCritics() async {
        isLoading = true
        errorMessage = nil
        do {
            let res = try await APIClient.shared.fetchCriticsDirectory()
            critics = res.critics
        } catch {
            errorMessage = error.localizedDescription
        }
        isLoading = false
    }
}

struct CriticsCodeOfConductSheet: View {
    @Environment(\.dismiss) private var dismiss

    private struct RuleItem: Identifiable {
        let id: String
        let icon: String
        let title: String
        let color: Color
        let bodyText: String
    }

    private let items: [RuleItem] = [
        RuleItem(id: "1", icon: "checkmark.shield.fill", title: "1. Editorial Independence", color: CinemaTheme.goldText, bodyText: "Every score and review must reflect your genuine opinion. Never accept payment, gifts, or undisclosed incentives for favorable scores."),
        RuleItem(id: "2", icon: "eye.fill", title: "2. Watched-It-Yourself Criticism", color: .cyan, bodyText: "Only review movies or TV seasons you genuinely watched. Zero plagiarized text, copy-pasted press releases, or coordinated review-bombing."),
        RuleItem(id: "3", icon: "clock.fill", title: "3. Early Screening & Embargo Integrity", color: CinemaTheme.purpleAccent, bodyText: "Approved Critics get early pre-release review access. Honor official studio/festival embargoes and avoid unwarned major spoilers."),
        RuleItem(id: "4", icon: "scale.3d", title: "4. Critique the Work, Not the Person", color: CinemaTheme.emeraldText, bodyText: "Sharp criticism of filmmaking is welcome. Hate speech, slurs, harassment, or personal attacks are never allowed."),
        RuleItem(id: "5", icon: "rosette", title: "5. Conflict of Interest Disclosure", color: .orange, bodyText: "Abstain or clearly disclose if you worked on a title or hold a financial/personal stake in its creators."),
        RuleItem(id: "6", icon: "star.fill", title: "6. Fair Moderation", color: CinemaTheme.indigo, bodyText: "Approved Critic (★) status is free and merit-based. theCineMontage may remove reviews or revoke status for violations."),
        RuleItem(id: "7", icon: "lock.shield.fill", title: "7. Content Ownership, Removal & Zero AI Training", color: CinemaTheme.emeraldText, bodyText: "Critics retain 100% copyright and ownership of their work. We display only short pull-quote excerpts linking directly to your publication, honor 1-click deletion anytime with zero retention, and never use critic reviews to train AI models or sell to third-party datasets."),
    ]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    VStack(alignment: .leading, spacing: 8) {
                        Label("EDITORIAL STANDARDS", systemImage: "star.fill")
                            .font(.caption2.weight(.black))
                            .foregroundStyle(CinemaTheme.purpleAccent)
                        Text("Critics Code of Conduct")
                            .font(.title2.weight(.black))
                            .foregroundStyle(CinemaTheme.textPrimary)
                        Text("Every accredited critic on theCineMontage agrees to uphold these core standards to keep our Critics Score honest and free from review-bombing.")
                            .font(.footnote)
                            .foregroundStyle(CinemaTheme.textSecondary)
                            .lineSpacing(3)
                    }
                    .padding(16)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .cinemaCard(cornerRadius: 18, accentBorder: CinemaTheme.purpleAccent)

                    ForEach(items) { item in
                        ruleCard(item)
                    }
                }
                .padding(16)
            }
            .background(CinemaTheme.background.ignoresSafeArea())
            .navigationTitle("Code of Conduct")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                        .font(.subheadline.weight(.bold))
                }
            }
        }
    }

    private func ruleCard(_ item: RuleItem) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 7) {
                Image(systemName: item.icon)
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(item.color)
                Text(item.title)
                    .font(.subheadline.weight(.heavy))
                    .foregroundStyle(CinemaTheme.textPrimary)
            }
            Text(item.bodyText)
                .font(.footnote)
                .foregroundStyle(CinemaTheme.textSecondary)
                .lineSpacing(3)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(CinemaTheme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(CinemaTheme.subtleBorder, lineWidth: 1)
        )
    }
}
