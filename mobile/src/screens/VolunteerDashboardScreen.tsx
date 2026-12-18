import React from 'react';
import { Pressable, SafeAreaView, Text } from 'react-native';
import { startPeerMesh } from '../networking/nearbyConnections';

export const VolunteerDashboardScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  return (
    <SafeAreaView style={{ flex: 1, padding: 20, backgroundColor: '#f8fafc' }}>
      <Pressable onPress={onBack}>
        <Text style={{ color: '#0f172a', fontWeight: '600', marginBottom: 12 }}>Back</Text>
      </Pressable>
      <Text style={{ fontSize: 20, fontWeight: '700', color: '#0f172a' }}>Volunteer Relay & Tasks</Text>
      <Pressable
        onPress={() => void startPeerMesh('VOLUNTEER_RELAY_NODE')}
        style={{ marginTop: 16, padding: 14, backgroundColor: '#0f172a', borderRadius: 8, alignItems: 'center' }}
      >
        <Text style={{ color: '#fff', fontWeight: '600' }}>Start Nearby Connections Mesh</Text>
      </Pressable>
    </SafeAreaView>
  );
};
