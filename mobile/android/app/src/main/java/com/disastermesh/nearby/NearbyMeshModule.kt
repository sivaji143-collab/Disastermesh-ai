package com.disastermesh.nearby

import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.android.gms.nearby.Nearby
import com.google.android.gms.nearby.connection.*
import java.nio.charset.StandardCharsets

/**
 * Real Android native integration for Google Nearby Connections API (Strategy.P2P_CLUSTER).
 * Store-and-forward relay rules (TTL, hop count, deduplication) are handled in TypeScript/SQLite
 * above this transport layer.
 */
class NearbyMeshModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private val serviceId = "com.disastermesh.nearby.SOS_MESH_V1"
    private val connectionsClient: ConnectionsClient by lazy {
        Nearby.getConnectionsClient(reactApplicationContext)
    }

    override fun getName(): String = "NearbyMeshModule"

    private fun emitEvent(eventName: String, params: WritableMap) {
        if (reactApplicationContext.hasActiveReactInstance()) {
            reactApplicationContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(eventName, params)
        }
    }

    private val payloadCallback = object : PayloadCallback() {
        override fun onPayloadReceived(endpointId: String, payload: Payload) {
            if (payload.type == Payload.Type.BYTES) {
                val bytes = payload.asBytes() ?: return
                val jsonString = String(bytes, StandardCharsets.UTF_8)
                val map = Arguments.createMap().apply {
                    putString("endpointId", endpointId)
                    putString("payloadJson", jsonString)
                }
                emitEvent("NearbyPayloadReceived", map)
            }
        }

        override fun onPayloadTransferUpdate(endpointId: String, update: PayloadTransferUpdate) {
            val map = Arguments.createMap().apply {
                putString("endpointId", endpointId)
                putString("payloadId", update.payloadId.toString())
                putInt("status", update.status)
            }
            emitEvent("NearbyTransferUpdate", map)
        }
    }

    private val connectionLifecycleCallback = object : ConnectionLifecycleCallback() {
        override fun onConnectionInitiated(endpointId: String, info: ConnectionInfo) {
            // Automatically accept peer connection in disaster emergency mesh mode
            connectionsClient.acceptConnection(endpointId, payloadCallback)
            val map = Arguments.createMap().apply {
                putString("endpointId", endpointId)
                putString("endpointName", info.endpointName)
                putString("authenticationToken", info.authenticationDigits)
            }
            emitEvent("NearbyConnectionInitiated", map)
        }

        override fun onConnectionResult(endpointId: String, result: ConnectionResolution) {
            val map = Arguments.createMap().apply {
                putString("endpointId", endpointId)
                putBoolean("connected", result.status.isSuccess)
                putInt("statusCode", result.status.statusCode)
            }
            emitEvent("NearbyConnectionResult", map)
        }

        override fun onDisconnected(endpointId: String) {
            val map = Arguments.createMap().apply {
                putString("endpointId", endpointId)
            }
            emitEvent("NearbyDisconnected", map)
        }
    }

    private val endpointDiscoveryCallback = object : EndpointDiscoveryCallback() {
        override fun onEndpointFound(endpointId: String, info: DiscoveredEndpointInfo) {
            val map = Arguments.createMap().apply {
                putString("endpointId", endpointId)
                putString("endpointName", info.endpointName)
                putString("serviceId", info.serviceId)
            }
            emitEvent("NearbyEndpointFound", map)
        }

        override fun onEndpointLost(endpointId: String) {
            val map = Arguments.createMap().apply {
                putString("endpointId", endpointId)
            }
            emitEvent("NearbyEndpointLost", map)
        }
    }

    @ReactMethod
    fun startAdvertising(deviceName: String, promise: Promise) {
        val options = AdvertisingOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).build()
        connectionsClient.startAdvertising(deviceName, serviceId, connectionLifecycleCallback, options)
            .addOnSuccessListener { promise.resolve(true) }
            .addOnFailureListener { e -> promise.reject("ADV_ERROR", e.message, e) }
    }

    @ReactMethod
    fun startDiscovery(promise: Promise) {
        val options = DiscoveryOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).build()
        connectionsClient.startDiscovery(serviceId, endpointDiscoveryCallback, options)
            .addOnSuccessListener { promise.resolve(true) }
            .addOnFailureListener { e -> promise.reject("DISC_ERROR", e.message, e) }
    }

    @ReactMethod
    fun requestConnection(localEndpointName: String, targetEndpointId: String, promise: Promise) {
        connectionsClient.requestConnection(localEndpointName, targetEndpointId, connectionLifecycleCallback)
            .addOnSuccessListener { promise.resolve(true) }
            .addOnFailureListener { e -> promise.reject("CONN_ERROR", e.message, e) }
    }

    @ReactMethod
    fun sendPayload(targetEndpointId: String, payloadJson: String, promise: Promise) {
        val payload = Payload.fromBytes(payloadJson.toByteArray(StandardCharsets.UTF_8))
        connectionsClient.sendPayload(targetEndpointId, payload)
            .addOnSuccessListener { promise.resolve(payload.id.toString()) }
            .addOnFailureListener { e -> promise.reject("SEND_ERROR", e.message, e) }
    }

    @ReactMethod
    fun disconnectFromEndpoint(endpointId: String) {
        connectionsClient.disconnectFromEndpoint(endpointId)
    }

    @ReactMethod
    fun stopAll() {
        connectionsClient.stopAdvertising()
        connectionsClient.stopDiscovery()
        connectionsClient.stopAllEndpoints()
    }
}
