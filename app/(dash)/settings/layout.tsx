import SettingsTabs from '@/components/SettingsTabs';
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <><div className="page-head"><div><h1>Settings</h1></div></div><SettingsTabs /><div className="stack">{children}</div></>;
}
