import React from 'react';
import { Text, View } from 'react-native';
import { MOBILE_STRINGS, type MobileLanguage } from '../localization/i18n';

export const NetworkBanner: React.FC<{ isOnline: boolean; language: MobileLanguage }> = ({
  isOnline,
  language,
}) => {
  const s = MOBILE_STRINGS[language];
  return (
    <View style={{ padding: 10, backgroundColor: isOnline ? '#ecfdf5' : '#fffbeb', borderRadius: 8 }}>
      <Text style={{ fontSize: 12, fontWeight: '600', color: isOnline ? '#065f46' : '#92400e' }}>
        {isOnline ? s.onlineBadge : s.offlineBadge}
      </Text>
    </View>
  );
};
