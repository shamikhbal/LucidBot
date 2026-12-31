import SwiftUI
import WidgetKit

enum BuddyMood {
  case calm
  case alert
  case busy
  case asleep
  case away

  init(_ data: ComplicationData) {
    if data.isLocked {
      self = .asleep
    } else if !data.isReady {
      self = .away
    } else if data.count > 0 {
      self = .alert
    } else if data.workingCount > 0 {
      self = .busy
    } else {
      self = .calm
    }
  }
}

enum BuddyPalette {
  static let top = Color(red: 0.659, green: 0.773, blue: 0.910)
  static let bottom = Color(red: 0.431, green: 0.565, blue: 0.722)
  static let ink = Color(red: 0.016, green: 0, blue: 0.027)
}

struct BuddyEyes: Shape {
  private static let left: [CGFloat] = [
    161.6, 154.1, 157.4, 161.9, 152.2, 169, 146, 175.3, 139, 180.7, 131.3, 185.1, 123.1, 188.3, 114.5, 190.4, 105.7,
    191.2, 96.9, 190.9, 88.2, 189.2, 79.8, 186.5, 71.9, 182.5, 64.7, 177.5, 58.1, 171.6, 52.5, 164.8, 47.9, 157.2,
    44.4, 149.1, 42, 140.6, 40.9, 131.9, 40.9, 123, 42.3, 114.3, 44.8, 105.8, 48.4, 97.8, 53.2, 90.4, 58.9, 83.6,
    65.5, 77.8, 72.9, 72.9, 80.9, 69.1, 89.3, 66.5, 98, 65, 81.6, 70.3, 67.3, 80.2, 56.4, 93.7, 49.8, 109.8, 48,
    127.2, 51.3, 144.4, 59.3, 159.9, 71.4, 172.6, 86.6, 181.2, 103.6, 185.2, 121, 184.2, 137.3, 178.2, 151.2, 167.9,
    161.6, 154.1, 151.2, 165.9, 137.8, 174.4, 122.6, 179, 106.5, 179.2, 91, 175.1, 77.1, 166.8, 66, 155.1, 58.5,
    140.8, 55.2, 125, 56.4, 109, 61.8, 93.9, 71.1, 80.9, 83.5, 71.1, 98, 65, 85.4, 71.8, 74.9, 81.7, 67.2, 94.1, 63,
    108.1, 62.5, 122.8, 65.8, 137.2, 72.8, 150.3, 82.9, 161.1, 95.4, 168.9, 109.5, 173.3, 124.1, 173.8, 138.3, 170.6,
    151.1, 163.8, 161.6, 154.1, 151, 161.8, 138.8, 166.8, 125.7, 168.6, 112.4, 167.3, 99.8, 162.8, 88.6, 155.4, 79.5,
    145.5, 73.1, 133.7, 69.7, 120.7, 69.6, 107.3, 72.6, 94.3, 78.6, 82.5, 87.3, 72.6, 98, 65, 92.2, 70.1, 87.1, 75.9,
    82.9, 82.3, 79.7, 89.3, 77.5, 96.7, 76.3, 104.3, 76.2, 112, 77.2, 119.6, 79.2, 127, 82.3, 134.1, 86.3, 140.6,
    91.2, 146.6, 96.9, 151.8, 103.2, 156.1, 110.1, 159.5, 117.4, 161.9, 125, 163.3, 132.7, 163.5, 140.4, 162.7, 147.8,
    160.9, 154.9, 158, 161.6, 154.1,
  ]
  private static let right: [CGFloat] = [
    172, 52, 177.7, 76.3, 202, 82, 177.7, 87.7, 172, 112, 166.3, 87.7, 142, 82, 166.3, 76.3, 172, 52, 172, 112, 172,
    82, 142, 82, 202, 82,
  ]
  private static let bounds = CGRect(x: 31, y: 47, width: 176, height: 149)
  private static let lineWidth: CGFloat = 9.5

  func path(in rect: CGRect) -> Path {
    let scale = min(rect.width / Self.bounds.width, rect.height / Self.bounds.height)
    let dx = rect.midX - Self.bounds.midX * scale
    let dy = rect.midY - Self.bounds.midY * scale
    var lines = Path()
    for values in [Self.left, Self.right] {
      let points = stride(from: 0, to: values.count - 1, by: 2).map {
        CGPoint(x: values[$0] * scale + dx, y: values[$0 + 1] * scale + dy)
      }
      lines.addLines(points)
    }
    return lines.strokedPath(
      StrokeStyle(lineWidth: Self.lineWidth * scale, lineCap: .round, lineJoin: .round))
  }
}

struct BuddyClosedEyes: Shape {
  func path(in rect: CGRect) -> Path {
    let eye = rect.width * 0.36
    let gap = rect.width - eye * 2
    var lines = Path()
    for start in [rect.minX, rect.minX + eye + gap] {
      lines.move(to: CGPoint(x: start, y: rect.midY))
      lines.addQuadCurve(
        to: CGPoint(x: start + eye, y: rect.midY),
        control: CGPoint(x: start + eye / 2, y: rect.midY + rect.height * 0.9))
    }
    return lines.strokedPath(StrokeStyle(lineWidth: rect.width * 0.09, lineCap: .round))
  }
}

struct BuddyFace: View {
  @Environment(\.widgetRenderingMode) private var renderingMode
  let mood: BuddyMood
  var badge = 0
  var badgeColor = Color.orange
  var details = true
  var systemBackground = true

  private var fullColor: Bool { renderingMode == .fullColor }
  private var ink: Color { fullColor ? BuddyPalette.ink : .white }
  private var showsBadge: Bool { details && badge > 0 }

  var body: some View {
    GeometryReader { proxy in
      let side = min(proxy.size.width, proxy.size.height)
      ZStack {
        background
        eyes(side: side)
          .offset(y: showsBadge ? -side * 0.1 : -side * 0.02)
        if showsBadge {
          badgeView(side: side)
            .offset(y: side * 0.27)
        } else if details && mood == .busy {
          dots(side: side)
            .offset(y: side * 0.26)
        }
      }
      .frame(width: proxy.size.width, height: proxy.size.height)
    }
    .opacity(mood == .away ? 0.5 : 1)
    .accessibilityHidden(true)
  }

  @ViewBuilder
  private var background: some View {
    if fullColor {
      Circle().fill(LinearGradient(colors: [BuddyPalette.top, BuddyPalette.bottom], startPoint: .top, endPoint: .bottom))
    } else if systemBackground {
      AccessoryWidgetBackground()
    } else {
      Circle().fill(Color.white.opacity(0.18))
    }
  }

  @ViewBuilder
  private func eyes(side: CGFloat) -> some View {
    if mood == .asleep {
      BuddyClosedEyes()
        .fill(ink)
        .frame(width: side * 0.6, height: side * 0.14)
        .widgetAccentable()
    } else {
      BuddyEyes()
        .fill(ink)
        .frame(width: side * 0.66, height: side * 0.38)
        .scaleEffect(mood == .alert ? 1.12 : 1)
        .offset(x: mood == .busy ? side * 0.05 : 0)
        .widgetAccentable()
    }
  }

  private func badgeView(side: CGFloat) -> some View {
    Text(verbatim: badge > 99 ? "99+" : "\(badge)")
      .font(.system(size: side * 0.24, weight: .bold, design: .rounded))
      .foregroundStyle(badgeColor == .orange ? Color.black : Color.white)
      .padding(.horizontal, side * 0.08)
      .frame(minWidth: side * 0.36, minHeight: side * 0.3)
      .background(Capsule().fill(badgeColor))
      .widgetAccentable()
  }

  private func dots(side: CGFloat) -> some View {
    HStack(spacing: side * 0.05) {
      ForEach(0..<3, id: \.self) { _ in
        Circle().frame(width: side * 0.08, height: side * 0.08)
      }
    }
    .foregroundStyle(ink.opacity(0.6))
    .widgetAccentable()
  }
}
