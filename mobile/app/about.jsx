import { useEffect } from 'react';
import { useNavigation } from 'expo-router';

import BackButton from '../src/components/BackButton.jsx';
import { StaticInfo } from '../src/screens/StaticInfo.jsx';

/** `/about` — the three principles. */
export default function AboutRoute() {
  const navigation = useNavigation();

  useEffect(() => {
    navigation.setOptions?.({ headerShown: false, title: 'Tentang' });
  }, [navigation]);

  return (
    <>
      <BackButton fallback="/login" />
      <StaticInfo variant="about" />
    </>
  );
}
