import { Redirect } from 'expo-router';

export default function SavedPlacesScreen() {
  return <Redirect href={'/(main)/profile/saved' as never} />;
}
