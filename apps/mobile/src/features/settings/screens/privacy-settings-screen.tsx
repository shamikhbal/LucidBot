import { router } from "expo-router";
import { Typography } from "heroui-native";
import { useAppLock } from "@/features/app-lock/model/app-lock";
import { appLockEnabled } from "@/features/app-lock/model/app-lock-storage";
import { useMobileSession } from "@/features/auth/context/mobile-session-context";
import { SettingsContent, SettingsRow, SettingsSection } from "@/features/settings/components/settings-content";
import { RowIcon } from "@/features/settings/components/settings-row-icon";
import { useText } from "@/shared/lib/text";
import { Lock, MonitorSmartphone } from "@/shared/ui/icons";

export function PrivacySettingsScreen() {
  const { t } = useText();
  const locked = useAppLock((state) =>
    state.status === "ready" ? (appLockEnabled(state.config) ? "on" : "off") : null,
  );
  const { session } = useMobileSession();
  return (
    <SettingsContent>
      <SettingsSection>
        <SettingsRow
          leading={<RowIcon icon={Lock} />}
          onPress={() => router.push("/settings/app-lock")}
          value={
            locked ? t(locked === "on" ? "mobile.settings.lowPower.on" : "mobile.settings.lowPower.off") : undefined
          }
        >
          <Typography.Paragraph>{t("mobile.appLock.title")}</Typography.Paragraph>
        </SettingsRow>
        {session ? (
          <SettingsRow leading={<RowIcon icon={MonitorSmartphone} />} onPress={() => router.push("/settings/sessions")}>
            <Typography.Paragraph>{t("mobile.settings.profile.accountSessions")}</Typography.Paragraph>
          </SettingsRow>
        ) : null}
      </SettingsSection>
    </SettingsContent>
  );
}
