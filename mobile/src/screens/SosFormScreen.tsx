import React, { useState } from 'react';
import { Pressable, SafeAreaView, Text, TextInput } from 'react-native';
import { createOfflineSosReport } from '../sos/sosEngine';
import type { MobileLanguage } from '../localization/i18n';

export const SosFormScreen: React.FC<{ language: MobileLanguage; onBack: () => void }> = ({
  language,
  onBack,
}) => {
  const [message, setMessage] = useState('');
  const [locationText, setLocationText] = useState('');
  const [status, setStatus] = useState('');

  async function submitOffline() {
    if (!message.trim()) return;
    const saved = await createOfflineSosReport({
      senderDeviceId: 'ANDROID_DEVICE_LOCAL',
      language,
      message,
      category: 'FLOOD',
      latitude: null,
      longitude: null,
      manualLocation: locationText || null,
      payloadSha256: '0'.repeat(64),
    });
    setStatus(`Saved offline (${saved.id.slice(0, 8)})`);
    setMessage('');
  }

  return (
    <SafeAreaView style={{ flex: 1, padding: 20, backgroundColor: '#ffffff' }}>
      <Pressable onPress={onBack}>
        <Text style={{ color: '#0f172a', fontWeight: '600', marginBottom: 12 }}>Back</Text>
      </Pressable>
      <Text style={{ fontSize: 20, fontWeight: '700', color: '#0f172a' }}>Offline SOS Report</Text>
      <TextInput
        multiline
        value={message}
        onChangeText={setMessage}
        placeholder="Describe emergency..."
        style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 12, marginTop: 12, minHeight: 90 }}
      />
      <TextInput
        value={locationText}
        onChangeText={setLocationText}
        placeholder="Manual location / landmark"
        style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 12, marginTop: 12 }}
      />
      <Pressable
        onPress={submitOffline}
        style={{ marginTop: 16, padding: 14, backgroundColor: '#dc2626', borderRadius: 8, alignItems: 'center' }}
      >
        <Text style={{ color: '#fff', fontWeight: '700' }}>Save SOS to SQLite</Text>
      </Pressable>
      {status ? <Text style={{ marginTop: 12, color: '#047857' }}>{status}</Text> : null}
    </SafeAreaView>
  );
};
