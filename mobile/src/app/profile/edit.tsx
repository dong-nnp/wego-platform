import { Redirect } from 'expo-router';

export default function EditProfileScreen() {
  return <Redirect href={'/(main)/profile/edit' as never} />;
}
