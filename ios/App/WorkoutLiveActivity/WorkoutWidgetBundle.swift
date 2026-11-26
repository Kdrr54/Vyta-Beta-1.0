import WidgetKit
import SwiftUI

@main
struct WorkoutWidgetBundle: WidgetBundle {
    var body: some Widget {
        WorkoutLiveActivityWidget()
        AurelVitalityWidget()
        AurelSleepWidget()
        AurelMetricsWidget()
    }
}
