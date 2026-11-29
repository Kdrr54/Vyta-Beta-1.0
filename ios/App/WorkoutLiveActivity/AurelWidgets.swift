import WidgetKit
import SwiftUI

struct AurelWidgetSnapshot: Codable {
    let score: Int
    let bodyEnergy: Int
    let batteryRing: Int
    let sleepScore: Int
    let sleepDurationMin: Int
    let sleepStartStr: String
    let sleepEndStr: String
    let bpm: Int
    let hrv: Int
    let spo2: Int
    let steps: Int
    let updatedAt: Double

    static let empty = AurelWidgetSnapshot(
        score: 0,
        bodyEnergy: 0,
        batteryRing: 0,
        sleepScore: 0,
        sleepDurationMin: 0,
        sleepStartStr: "--:--",
        sleepEndStr: "--:--",
        bpm: 0,
        hrv: 0,
        spo2: 0,
        steps: 0,
        updatedAt: 0
    )

    static func load(for referenceDate: Date = Date()) -> AurelWidgetSnapshot {
        guard
            let defaults = UserDefaults(suiteName: "group.lt.manodrabuziai.fr.ZCU3WN2ZW4"),
            let data = defaults.data(forKey: "aurel_widget_snapshot"),
            let decoded = try? JSONDecoder().decode(AurelWidgetSnapshot.self, from: data)
        else {
            return .empty
        }
        if decoded.updatedAt > 0 {
            let snapDate = Date(timeIntervalSince1970: decoded.updatedAt)
            if !Calendar.current.isDate(snapDate, inSameDayAs: referenceDate) {
                return AurelWidgetSnapshot(
                    score: 0,
                    bodyEnergy: 0,
                    batteryRing: decoded.batteryRing,
                    sleepScore: 0,
                    sleepDurationMin: 0,
                    sleepStartStr: "--:--",
                    sleepEndStr: "--:--",
                    bpm: 0,
                    hrv: 0,
                    spo2: 0,
                    steps: 0,
                    updatedAt: decoded.updatedAt
                )
            }
        }
        return decoded
    }

    var sleepDurationText: String {
        guard sleepDurationMin > 0 else { return "--" }
        let h = sleepDurationMin / 60
        let m = sleepDurationMin % 60
        return "\(h)h\(String(format: "%02d", m))"
    }

    var stepsText: String {
        guard steps > 0 else { return "0" }
        if steps >= 1000 {
            let k = Double(steps) / 1000.0
            return String(format: "%.1fk", k)
        }
        return "\(steps)"
    }
}

struct AurelEntry: TimelineEntry {
    let date: Date
    let snapshot: AurelWidgetSnapshot
}

struct AurelTimelineProvider: TimelineProvider {
    func placeholder(in context: Context) -> AurelEntry {
        AurelEntry(
            date: Date(),
            snapshot: AurelWidgetSnapshot(
                score: 86,
                bodyEnergy: 78,
                batteryRing: 88,
                sleepScore: 84,
                sleepDurationMin: 455,
                sleepStartStr: "23:30",
                sleepEndStr: "07:05",
                bpm: 64,
                hrv: 62,
                spo2: 98,
                steps: 6420,
                updatedAt: Date().timeIntervalSince1970
            )
        )
    }

    func getSnapshot(in context: Context, completion: @escaping (AurelEntry) -> Void) {
        completion(AurelEntry(date: Date(), snapshot: AurelWidgetSnapshot.load()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<AurelEntry>) -> Void) {
        let now = Date()
        let currentEntry = AurelEntry(date: now, snapshot: AurelWidgetSnapshot.load(for: now))
        var entries: [AurelEntry] = [currentEntry]
        if let tomorrow = Calendar.current.date(byAdding: .day, value: 1, to: now) {
            let nextMidnight = Calendar.current.startOfDay(for: tomorrow)
            if nextMidnight > now {
                entries.append(AurelEntry(date: nextMidnight, snapshot: AurelWidgetSnapshot.load(for: nextMidnight)))
            }
        }
        let nextRefresh = Calendar.current.date(byAdding: .minute, value: 15, to: now) ?? now.addingTimeInterval(900)
        completion(Timeline(entries: entries, policy: .after(nextRefresh)))
    }
}

extension View {
    @ViewBuilder
    func aurelWidgetContainer() -> some View {
        if #available(iOS 17.0, *) {
            self.containerBackground(for: .widget) {
                Color(red: 12/255, green: 12/255, blue: 15/255)
            }
        } else {
            self
                .padding()
                .background(Color(red: 12/255, green: 12/255, blue: 15/255))
        }
    }
}

// MARK: - 1. Vitalité & Bague Widget
public struct AurelVitalityWidget: Widget {
    public init() {}
    public let kind: String = "AurelVitalityWidget"

    public var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: AurelTimelineProvider()) { entry in
            AurelVitalityWidgetView(entry: entry)
                .aurelWidgetContainer()
        }
        .configurationDisplayName("Aurel · Vitalité & Bague")
        .description("Score du jour, Body Energy et batterie de ta bague.")
        .supportedFamilies([
            .accessoryCircular,
            .accessoryRectangular,
            .accessoryInline,
            .systemSmall,
            .systemMedium
        ])
    }
}

struct AurelVitalityWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: AurelEntry

    private var s: AurelWidgetSnapshot { entry.snapshot }

    var body: some View {
        switch family {
        case .accessoryCircular:
            Gauge(value: Double(min(100, max(0, s.score))), in: 0...100) {
                Image(systemName: "circle.circle")
            } currentValueLabel: {
                Text(s.score > 0 ? "\(s.score)" : "--")
                    .font(.system(size: 16, weight: .bold, design: .rounded))
            }
            .gaugeStyle(.accessoryCircular)

        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 4) {
                    Image(systemName: "sparkles")
                        .font(.system(size: 10, weight: .bold))
                    Text("AUREL · VITALITÉ")
                        .font(.system(size: 10, weight: .bold))
                }
                .opacity(0.85)

                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(s.score > 0 ? "\(s.score)" : "--")
                        .font(.system(size: 22, weight: .heavy, design: .rounded))
                    Text("Score")
                        .font(.system(size: 11, weight: .semibold))
                        .opacity(0.75)
                    Spacer()
                    Label(s.batteryRing > 0 ? "\(s.batteryRing)%" : "--%", systemImage: "battery.75")
                        .font(.system(size: 11, weight: .semibold, design: .monospaced))
                }

                Text("Énergie \(s.bodyEnergy > 0 ? "\(s.bodyEnergy)%" : "--%")")
                    .font(.system(size: 11, weight: .medium))
                    .opacity(0.8)
            }

        case .accessoryInline:
            Label(
                "Score \(s.score > 0 ? "\(s.score)" : "--") · Bague \(s.batteryRing > 0 ? "\(s.batteryRing)%" : "--%")",
                systemImage: "circle.circle"
            )

        case .systemSmall:
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text("AUREL")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundColor(Color(red: 167/255, green: 139/255, blue: 250/255))
                    Spacer()
                    Text(s.batteryRing > 0 ? "\(s.batteryRing)%" : "--%")
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                        .foregroundColor(Color(red: 48/255, green: 209/255, blue: 88/255))
                }
                Spacer()
                Text(s.score > 0 ? "\(s.score)" : "--")
                    .font(.system(size: 36, weight: .heavy, design: .rounded))
                    .foregroundColor(.white)
                Text("Énergie \(s.bodyEnergy > 0 ? "\(s.bodyEnergy)%" : "--%")")
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundColor(.white.opacity(0.65))
            }

        default:
            HStack(spacing: 16) {
                VStack(alignment: .leading, spacing: 6) {
                    Text("VITALITÉ")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundColor(Color(red: 167/255, green: 139/255, blue: 250/255))
                    Text(s.score > 0 ? "\(s.score) / 100" : "-- / 100")
                        .font(.system(size: 26, weight: .heavy, design: .rounded))
                        .foregroundColor(.white)
                    Text("Body Energy : \(s.bodyEnergy > 0 ? "\(s.bodyEnergy)%" : "--%")")
                        .font(.system(size: 12, weight: .medium))
                        .foregroundColor(.white.opacity(0.7))
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 6) {
                    Image(systemName: "battery.100")
                        .font(.system(size: 16))
                        .foregroundColor(Color(red: 48/255, green: 209/255, blue: 88/255))
                    Text(s.batteryRing > 0 ? "\(s.batteryRing)%" : "--%")
                        .font(.system(size: 20, weight: .bold, design: .monospaced))
                        .foregroundColor(.white)
                    Text("Bague")
                        .font(.system(size: 11))
                        .foregroundColor(.white.opacity(0.55))
                }
            }
        }
    }
}

// MARK: - 2. Sommeil Widget
public struct AurelSleepWidget: Widget {
    public init() {}
    public let kind: String = "AurelSleepWidget"

    public var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: AurelTimelineProvider()) { entry in
            AurelSleepWidgetView(entry: entry)
                .aurelWidgetContainer()
        }
        .configurationDisplayName("Aurel · Sommeil")
        .description("Durée, score et horaires de ta dernière nuit.")
        .supportedFamilies([
            .accessoryCircular,
            .accessoryRectangular,
            .accessoryInline,
            .systemSmall,
            .systemMedium
        ])
    }
}

struct AurelSleepWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: AurelEntry

    private var s: AurelWidgetSnapshot { entry.snapshot }

    var body: some View {
        switch family {
        case .accessoryCircular:
            Gauge(value: Double(min(100, max(0, s.sleepScore))), in: 0...100) {
                Image(systemName: "moon.stars.fill")
            } currentValueLabel: {
                Text(s.sleepScore > 0 ? "\(s.sleepScore)" : "--")
                    .font(.system(size: 15, weight: .bold, design: .rounded))
            }
            .gaugeStyle(.accessoryCircular)

        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 4) {
                    Image(systemName: "moon.fill")
                        .font(.system(size: 10, weight: .bold))
                    Text("SOMMEIL")
                        .font(.system(size: 10, weight: .bold))
                }
                .opacity(0.85)

                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(s.sleepDurationText)
                        .font(.system(size: 20, weight: .heavy, design: .rounded))
                    Spacer()
                    Text(s.sleepScore > 0 ? "\(s.sleepScore)/100" : "--")
                        .font(.system(size: 12, weight: .bold, design: .monospaced))
                }

                Text("\(s.sleepStartStr) → \(s.sleepEndStr)")
                    .font(.system(size: 11, weight: .medium, design: .monospaced))
                    .opacity(0.8)
            }

        case .accessoryInline:
            Label("Sommeil \(s.sleepDurationText) · \(s.sleepScore > 0 ? "\(s.sleepScore)/100" : "--")", systemImage: "moon.fill")

        case .systemSmall:
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Image(systemName: "moon.stars.fill")
                        .foregroundColor(Color(red: 167/255, green: 139/255, blue: 250/255))
                    Spacer()
                    Text(s.sleepScore > 0 ? "\(s.sleepScore)" : "--")
                        .font(.system(size: 12, weight: .bold, design: .monospaced))
                        .foregroundColor(Color(red: 167/255, green: 139/255, blue: 250/255))
                }
                Spacer()
                Text(s.sleepDurationText)
                    .font(.system(size: 28, weight: .heavy, design: .rounded))
                    .foregroundColor(.white)
                Text("\(s.sleepStartStr) → \(s.sleepEndStr)")
                    .font(.system(size: 11, weight: .medium, design: .monospaced))
                    .foregroundColor(.white.opacity(0.6))
            }

        default:
            HStack {
                VStack(alignment: .leading, spacing: 6) {
                    Text("SOMMEIL")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundColor(Color(red: 167/255, green: 139/255, blue: 250/255))
                    Text(s.sleepDurationText)
                        .font(.system(size: 28, weight: .heavy, design: .rounded))
                        .foregroundColor(.white)
                    Text("\(s.sleepStartStr) → \(s.sleepEndStr)")
                        .font(.system(size: 12, design: .monospaced))
                        .foregroundColor(.white.opacity(0.65))
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 4) {
                    Text(s.sleepScore > 0 ? "\(s.sleepScore)" : "--")
                        .font(.system(size: 32, weight: .heavy, design: .rounded))
                        .foregroundColor(Color(red: 167/255, green: 139/255, blue: 250/255))
                    Text("Score / 100")
                        .font(.system(size: 11))
                        .foregroundColor(.white.opacity(0.55))
                }
            }
        }
    }
}

// MARK: - 3. Constantes & Pas Widget
public struct AurelMetricsWidget: Widget {
    public init() {}
    public let kind: String = "AurelMetricsWidget"

    public var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: AurelTimelineProvider()) { entry in
            AurelMetricsWidgetView(entry: entry)
                .aurelWidgetContainer()
        }
        .configurationDisplayName("Aurel · Constantes & Pas")
        .description("Dernier BPM, VRC (ms) et pas du jour.")
        .supportedFamilies([
            .accessoryCircular,
            .accessoryRectangular,
            .accessoryInline,
            .systemSmall,
            .systemMedium
        ])
    }
}

struct AurelMetricsWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: AurelEntry

    private var s: AurelWidgetSnapshot { entry.snapshot }

    var body: some View {
        switch family {
        case .accessoryCircular:
            VStack(spacing: 1) {
                Image(systemName: "heart.fill")
                    .font(.system(size: 11))
                Text(s.bpm > 0 ? "\(s.bpm)" : "--")
                    .font(.system(size: 16, weight: .heavy, design: .rounded))
                Text("BPM")
                    .font(.system(size: 8, weight: .bold))
                    .opacity(0.7)
            }

        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 4) {
                    Image(systemName: "waveform.path.ecg")
                        .font(.system(size: 10, weight: .bold))
                    Text("CONSTANTES")
                        .font(.system(size: 10, weight: .bold))
                }
                .opacity(0.85)

                HStack(spacing: 10) {
                    Text(s.bpm > 0 ? "♥ \(s.bpm)" : "♥ --")
                        .font(.system(size: 15, weight: .bold, design: .rounded))
                    Text(s.hrv > 0 ? "VRC \(s.hrv)" : "VRC --")
                        .font(.system(size: 13, weight: .semibold, design: .rounded))
                }

                Text("Pas : \(s.steps > 0 ? "\(s.steps)" : "0")")
                    .font(.system(size: 11, weight: .medium, design: .monospaced))
                    .opacity(0.8)
            }

        case .accessoryInline:
            Label("♥ \(s.bpm > 0 ? "\(s.bpm)" : "--") · \(s.stepsText) pas", systemImage: "heart.fill")

        case .systemSmall:
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Image(systemName: "heart.fill")
                        .foregroundColor(Color(red: 255/255, green: 69/255, blue: 58/255))
                    Spacer()
                    Text(s.hrv > 0 ? "\(s.hrv) ms" : "-- ms")
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                        .foregroundColor(Color(red: 163/255, green: 230/255, blue: 53/255))
                }
                Spacer()
                Text(s.bpm > 0 ? "\(s.bpm) BPM" : "-- BPM")
                    .font(.system(size: 22, weight: .heavy, design: .rounded))
                    .foregroundColor(.white)
                Text("\(s.steps > 0 ? "\(s.steps)" : "0") pas")
                    .font(.system(size: 11, weight: .semibold, design: .monospaced))
                    .foregroundColor(.white.opacity(0.65))
            }

        default:
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("FC")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundColor(Color(red: 255/255, green: 69/255, blue: 58/255))
                    Text(s.bpm > 0 ? "\(s.bpm)" : "--")
                        .font(.system(size: 26, weight: .heavy, design: .rounded))
                        .foregroundColor(.white)
                    Text("BPM")
                        .font(.system(size: 10))
                        .foregroundColor(.white.opacity(0.55))
                }
                Spacer()
                VStack(alignment: .leading, spacing: 4) {
                    Text("VRC")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundColor(Color(red: 163/255, green: 230/255, blue: 53/255))
                    Text(s.hrv > 0 ? "\(s.hrv)" : "--")
                        .font(.system(size: 26, weight: .heavy, design: .rounded))
                        .foregroundColor(.white)
                    Text("ms")
                        .font(.system(size: 10))
                        .foregroundColor(.white.opacity(0.55))
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 4) {
                    Text("PAS")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundColor(Color(red: 56/255, green: 189/255, blue: 248/255))
                    Text(s.stepsText)
                        .font(.system(size: 26, weight: .heavy, design: .rounded))
                        .foregroundColor(.white)
                    Text("aujourd'hui")
                        .font(.system(size: 10))
                        .foregroundColor(.white.opacity(0.55))
                }
            }
        }
    }
}
