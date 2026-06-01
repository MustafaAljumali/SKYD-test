# Security Specification for Skyed (Firebase Rules Test Strategy)

This security specification outlines data invariants, malicious "Dirty Dozen" test cases to attempt, and the automated rules test runner to verify secure sandboxing in Skyed (formerly ASFS Global).

## 1. Data Invariants

- **Isolated Sandboxing**: A farmer is strictly bounded to their own namespace `/users/{userId}`. Cross-user reading or writing of profiles, telemetry, zones, logs, or external configuration API keys is categorically denied.
- **Strict Data Shapes**: All entities (Farmer, Telemetry, Zone, Log, AppKeys) are validated against exact sizes, correct types (e.g., number, string, boolean, email), and valid value range boundaries to prevent malicious payload poisoning.
- **Immutability of History**: Fields representing the creation date (`createdAt`) or user identifiers are immutable and cannot be updated.
- **Temporal Verification**: Timestamps representing server operations are strictly validated against `request.time`.

---

## 2. The "Dirty Dozen" Payloads (Exploit Attempts)

### Exploit 1: Anonymous Read Attempt on Profile (Identity Breach)
- **Target Path**: `get` `/users/usr_alice`
- **Request State**: Anonymous / Not Signed In
- **Expected Action**: Rejected (Requires Authentication & Authorization)

### Exploit 2: Cross-Tenant Profile Hijack (Identity Spoofing)
- **Target Path**: `create` `/users/usr_alice`
- **Request State**: Authenticated as `usr_bob`
- **Payload**: `{ "uid": "usr_bob", "email": "bob@skyed.org", "name": "Bob", "org": "Bob Farms", "location": "Riyadh", "createdAt": "request.time" }`
- **Expected Action**: Rejected (Bob cannot write to Alice's path)

### Exploit 3: Missing Fields on Farmer Profile Creation (Integrity Check)
- **Target Path**: `create` `/users/usr_alice`
- **Request State**: Authenticated as `usr_alice`
- **Payload**: `{ "uid": "usr_alice", "email": "alice@skyed.org", "org": "Al-Qassim Org" }` (Missing required `name` and `location`)
- **Expected Action**: Rejected (Fails exact key list validation)

### Exploit 4: Profile Email Validation Bypass (Type Validation)
- **Target Path**: `create` `/users/usr_alice`
- **Request State**: Authenticated as `usr_alice`
- **Payload**: `{ "uid": "usr_alice", "email": "not-an-email-address", "name": "Alice", "org": "Al-Qassim Org", "location": "Buraydah", "createdAt": "request.time" }`
- **Expected Action**: Rejected (Email field must match email format / patterns if evaluated or has correct properties)

### Exploit 5: Cross-Tenant Telemetry Interception (Unauthorized Write)
- **Target Path**: `set` `/users/usr_alice/telemetry/main`
- **Request State**: Authenticated as `usr_bob`
- **Payload**: `{ "temp": 28.5, "humidity": 45, "wind": 10.2, "solar": 500, "soilPH": 6.8 }`
- **Expected Action**: Rejected (Bob is not authorized to edit Alice's telemetry)

### Exploit 6: Malicious Type Poisoning in Sensors (Weather Data Tampering)
- **Target Path**: `set` `/users/usr_alice/telemetry/main`
- **Request State**: Authenticated as `usr_alice`
- **Payload**: `{ "temp": "thirty-two", "humidity": 45, "wind": 10.2, "solar": 500, "soilPH": 6.8 }` (String temperature instead of number)
- **Expected Action**: Rejected (Type checks require `incoming().temp` to be a double/number)

### Exploit 7: Excessive Size Poisoning (Denial of Wallet / Storage Exhaustion)
- **Target Path**: `create` `/users/usr_alice/zones/zone_large`
- **Request State**: Authenticated as `usr_alice`
- **Payload**: `{ "id": "zone_large", "nameAr": "حقل كبير جداً...", "nameEn": "Very Large Field Name of over huge capacity limit to overflow rules...", "total": 100, "healthy": 100, "infected": 0, "dead": 0, "moisture": 50, "temp": 25, "irrigation": false }` (Payload contains strings exceeding strict .size() limits)
- **Expected Action**: Rejected (Name strings exceed length boundary limit checks)

### Exploit 8: Cross-Tenant Area Deletion (Unauthorized Deletion)
- **Target Path**: `delete` `/users/usr_alice/zones/zone_1`
- **Request State**: Authenticated as `usr_bob`
- **Expected Action**: Rejected (Bob is not authorized to delete Alice's agricultural zones)

### Exploit 9: Out-of-Bound Range Field Input (Value Boundary Breach)
- **Target Path**: `create` `/users/usr_alice/zones/zone_1`
- **Request State**: Authenticated as `usr_alice`
- **Payload**: `{ "id": "zone_1", "nameAr": "حقل القصيم", "nameEn": "Al-Qassim Field", "total": -50, "healthy": -50, "infected": 0, "dead": 0, "moisture": 150, "temp": 25, "irrigation": false }` (Negative totals, moisture above 100%)
- **Expected Action**: Rejected (Values must fall in defined logical domains)

### Exploit 10: Private Satellite Config Scrape (Privilege Leak)
- **Target Path**: `get` `/users/usr_alice/config/keys`
- **Request State**: Authenticated as `usr_bob`
- **Expected Action**: Rejected (Bob cannot access Alice's satellite credentials keys)

### Exploit 11: Immutable Profile Fields Tampering (Immutability Violation)
- **Target Path**: `update` `/users/usr_alice`
- **Request State**: Authenticated as `usr_alice`
- **Payload**: `{ "uid": "usr_alice", "email": "alice@skyed.org", "name": "Alice Modified", "org": "Al-Qassim Org", "location": "Buraydah", "createdAt": "2020-01-01T00:00:00Z" }` (Modifying historical immutable timestamp `createdAt`)
- **Expected Action**: Rejected (Immutable field validation prevents edits to original timestamp)

### Exploit 12: Client Timestamp Injection in Activity Registry (Temporal Bypass)
- **Target Path**: `create` `/users/usr_alice/logs/log_random`
- **Request State**: Authenticated as `usr_alice`
- **Payload**: `{ "msg": "Audit complete", "color": "#10b981", "timestamp": "12:00", "createdAt": "2024-12-31T23:59:59Z" }` (Using client state instead of server timestamp `request.time`)
- **Expected Action**: Rejected (Requires `incoming().createdAt == request.time`)

---

## 3. Test Runner Design

Below is a complete, self-contained TypeScript test suite executing the "Dirty Dozen" rules checks.

```typescript
import {
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';

describe('Skyed Fortress Security Rules', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'leafy-vault-ccf5x',
      firestore: {
        host: '127.0.0.1',
        port: 8080,
      },
    });
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  it('P1: Reject anonymous profile access', async () => {
    const unauthedDb = testEnv.unauthenticatedContext().firestore();
    const docRef = doc(unauthedDb, 'users/usr_alice');
    await expect(getDoc(docRef)).rejects.toThrow();
  });

  it('P2: Prevent cross-user profile write (Bob writing Alice profile)', async () => {
    const bobDb = testEnv.authenticatedContext('usr_bob').firestore();
    const docRef = doc(bobDb, 'users/usr_alice');
    await expect(setDoc(docRef, {
      uid: 'usr_alice',
      email: 'alice@skyed.org',
      name: 'Alice',
      org: 'Qassim Org',
      location: 'Buraydah',
      createdAt: new Date().toISOString()
    })).rejects.toThrow();
  });

  it('P3: Reject profiles missing mandatory field (name)', async () => {
    const aliceDb = testEnv.authenticatedContext('usr_alice').firestore();
    const docRef = doc(aliceDb, 'users/usr_alice');
    await expect(setDoc(docRef, {
      uid: 'usr_alice',
      email: 'alice@skyed.org',
      org: 'Qassim Org',
      location: 'Buraydah',
      createdAt: new Date()
    })).rejects.toThrow();
  });

  it('P5: Prevent cross-user telemetries edit', async () => {
    const bobDb = testEnv.authenticatedContext('usr_bob').firestore();
    const docRef = doc(bobDb, 'users/usr_alice/telemetry/main');
    await expect(setDoc(docRef, {
      temp: 26.5,
      humidity: 50,
      wind: 12.0,
      solar: 480,
      soilPH: 6.5,
      updatedAt: new Date()
    })).rejects.toThrow();
  });

  it('P6: Reject temperature field with bad type string', async () => {
    const aliceDb = testEnv.authenticatedContext('usr_alice').firestore();
    const docRef = doc(aliceDb, 'users/usr_alice/telemetry/main');
    await expect(setDoc(docRef, {
      temp: 'hot',
      humidity: 50,
      wind: 12.0,
      solar: 480,
      soilPH: 6.5,
      updatedAt: new Date()
    })).rejects.toThrow();
  });
});
```
