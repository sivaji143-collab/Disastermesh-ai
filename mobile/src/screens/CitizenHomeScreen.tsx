import React from 'react';
import { Pressable, SafeAreaView, Text, View } from 'react-native';
import { NetworkBanner } from '../components/NetworkBanner';
import { MOBILE_STRINGS, type MobileLanguage } from '../localization/i18n';

export const CitizenHomeScreen: React.FC<{
  language: MobileLanguage;
  onChangeLanguage: (lang: MobileLanguage) => void;
  onOpenSosForm: () => void;
  onOpenVolunteer: () => void;
}> = ({ language, onChangeLanguage, onOpenSosForm, onOpenVolunteer }) => {
  const s = MOBILE_STRINGS[language];
  return (
    <SafeAreaView style={{ flex: 1, padding: 20, backgroundColor: '#f8fafc' }}>
      <Text style={{ fontSize: 24, fontWeight: '700', color: '#0f172a' }}>{s.title}</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginVertical: 12 }}>
        {(['en', 'te', 'hi'] as const).map((code) => (
          <Pressable
            key={code}
            onPress={() => onChangeLanguage(code)}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              backgroundColor: language === code ? '#0f172a' : '#e2e8f0',
              borderRadius: 6,
            }}
          >
            <Text style={{ color: language === code ? '#fff' : '#0f172a', fontWeight: '600' }}>
              {code.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>
      <NetworkBanner isOnline={false} language={language} />
      <Pressable
        onPress={onOpenSosForm}
        style={{ marginTop: 24, padding: 18, backgroundColor: '#dc2626', borderRadius: 10, alignItems: 'center' }}
      >
        <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>{s.createSos}</Text>
      </Pressable>
      <Pressable
        onPress={onOpenVolunteer}
        style={{ marginTop: 12, padding: 16, backgroundColor: '#0f172a', borderRadius: 10, alignItems: 'center' }}
      >
        <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>{s.volunteerMode}</Text>
      </Pressable>
      <Text style={{ marginTop: 20, fontSize: 12, color: '#475569' }}>{s.disclaimer}</Text>
    </SafeAreaView>
  );
};
