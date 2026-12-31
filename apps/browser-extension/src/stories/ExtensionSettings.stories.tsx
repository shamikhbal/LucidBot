import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { SITES_KEY } from "../client-browser-messages";
import { SettingsScreen } from "../SettingsScreen";
import { PanelFrame } from "./story-frame";
import { installStoryChrome } from "./story-server";

const meta = {
  title: "Extension/Settings",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const SITES = {
  "https://news.ycombinator.com": "always",
  "https://docs.google.com": "always",
  "https://linear.app": "always",
  "https://www.a-very-long-subdomain-name.example-shop.co.uk": "always",
};

function Settings(props: { canShare?: boolean; sites?: boolean }) {
  installStoryChrome({
    ...(props.sites === false ? {} : { [SITES_KEY]: SITES }),
  });
  return (
    <PanelFrame>
      <SettingsScreen canShare={props.canShare ?? true} onBack={() => undefined} />
    </PanelFrame>
  );
}

export const AllowedSites: Story = { render: () => <Settings /> };

export const NoAllowedSites: Story = { render: () => <Settings sites={false} /> };

export const ServerWithoutSharedTabs: Story = { render: () => <Settings canShare={false} /> };
