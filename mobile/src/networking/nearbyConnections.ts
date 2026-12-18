import { NativeEventEmitter, NativeModules } from 'react-native';

const { NearbyMeshModule } = NativeModules;

export interface SosRelayEnvelope {
  type: 'SOS_PACKET' | 'SOS_ACK';
  sosId: string;
  senderDeviceId: string;
  originalLanguage: 'en' | 'te' | 'hi';
  originalMessage: string;
  category: string;
  latitude: number | null;
  longitude: number | null;
  manualLocation: string | null;
  hopCount: number;
  maxHops: number;
  ttlSeconds: number;
  expiresAt: string;
  payloadSha256: string;
  relayTrail: string[];
  createdOfflineAt: string;
}

export class StoreAndForwardRelayEngine {
  private seenIds = new Set<string>();

  constructor(initialSeenIds: string[] = []) {
    initialSeenIds.forEach((id) => this.seenIds.add(id));
  }

  public shouldAcceptPacket(envelope: SosRelayEnvelope): { accept: boolean; reason: string } {
    if (envelope.type === 'SOS_ACK') {
      return { accept: true, reason: 'ACK_RECEIVED' };
    }
    if (this.seenIds.has(envelope.sosId)) {
      return { accept: false, reason: 'DUPLICATE_SUPPRESSED' };
    }
    if (envelope.hopCount >= envelope.maxHops) {
      return { accept: false, reason: 'MAX_HOPS_REACHED' };
    }
    if (Date.now() > new Date(envelope.expiresAt).getTime()) {
      return { accept: false, reason: 'TTL_EXPIRED' };
    }
    return { accept: true, reason: 'ACCEPTED' };
  }

  public prepareForwardEnvelope(envelope: SosRelayEnvelope, currentDeviceId: string): SosRelayEnvelope {
    this.seenIds.add(envelope.sosId);
    return {
      ...envelope,
      hopCount: envelope.hopCount + 1,
      relayTrail: [...envelope.relayTrail, currentDeviceId],
    };
  }
}

export function createNearbyEventEmitter(): NativeEventEmitter | null {
  if (!NearbyMeshModule) return null;
  return new NativeEventEmitter(NearbyMeshModule);
}

export async function startPeerMesh(deviceName: string): Promise<void> {
  if (!NearbyMeshModule) {
    throw new Error('NearbyMeshModule native Android bridge is unavailable on this runtime.');
  }
  await NearbyMeshModule.startAdvertising(deviceName);
  await NearbyMeshModule.startDiscovery();
}

export async function transferSosEnvelope(endpointId: string, envelope: SosRelayEnvelope): Promise<string> {
  if (!NearbyMeshModule) {
    throw new Error('NearbyMeshModule native Android bridge is unavailable.');
  }
  return NearbyMeshModule.sendPayload(endpointId, JSON.stringify(envelope));
}
