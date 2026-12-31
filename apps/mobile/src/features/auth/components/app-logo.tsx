import { APP_LOGO_CORNER, APP_LOGO_EYE_POINTS, APP_LOGO_SIZE } from "@openbot/brand/app-logo-shape";
import type { ComponentProps } from "react";
import { Pressable, View } from "react-native";
import Animated from "react-native-reanimated";
import Svg, { Polyline, Rect } from "react-native-svg";
import { useCSSVariable } from "uniwind";

import { type AppLogoAnimation, useAppLogoMotion } from "@/features/auth/components/use-app-logo-motion";
import { useText } from "@/shared/lib/text";

export interface AppLogoProps {
  animation?: AppLogoAnimation;
  size: number;
}

const MOON = { x: 101.3, y: 127.9, points: APP_LOGO_EYE_POINTS.left };
const STAR = { x: 172, y: 82, points: APP_LOGO_EYE_POINTS.right };

function resolveColor(value: string | number | undefined, fallback: string): string {
  return String(value ?? fallback);
}

export function AppLogo({ animation = "none", size }: AppLogoProps) {
  const { t } = useText();
  const backgroundColor = resolveColor(useCSSVariable("--openbot-logo-production"), "#84adde");
  const eyeColor = resolveColor(useCSSVariable("--openbot-logo-eye"), "#040007");
  const { handlePressIn, leftEyeAnimatedStyle, rightEyeAnimatedStyle } = useAppLogoMotion({ animation, size });
  const eyeLayerStyle = {
    height: size,
    left: 0,
    position: "absolute" as const,
    top: 0,
    width: size,
  };
  const part = (
    { x, y, points }: typeof MOON | typeof STAR,
    animatedStyle: ComponentProps<typeof Animated.View>["style"],
  ) => (
    <Animated.View
      pointerEvents="none"
      style={[
        eyeLayerStyle,
        { transformOrigin: [(x * size) / APP_LOGO_SIZE, (y * size) / APP_LOGO_SIZE, 0] },
        animatedStyle,
      ]}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${APP_LOGO_SIZE} ${APP_LOGO_SIZE}`}>
        <Polyline
          points={points}
          fill="none"
          stroke={eyeColor}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={9.5}
        />
      </Svg>
    </Animated.View>
  );

  const logo = (
    <View
      style={{ height: size, width: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size} viewBox={`0 0 ${APP_LOGO_SIZE} ${APP_LOGO_SIZE}`}>
        <Rect
          width={APP_LOGO_SIZE}
          height={APP_LOGO_SIZE}
          rx={APP_LOGO_CORNER}
          ry={APP_LOGO_CORNER}
          fill={backgroundColor}
        />
      </Svg>

      {part(MOON, leftEyeAnimatedStyle)}

      {part(STAR, rightEyeAnimatedStyle)}
    </View>
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("mobile.auth.logo.animate")}
      accessibilityHint={t("mobile.auth.logo.animateHint")}
      onPressIn={handlePressIn}
      pressRetentionOffset={12}
    >
      {logo}
    </Pressable>
  );
}
