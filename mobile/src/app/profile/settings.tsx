import { Redirect } from 'expo-router';

export default function SettingsScreen() {
  return <Redirect href={'/(main)/profile/settings' as never} />;
}
