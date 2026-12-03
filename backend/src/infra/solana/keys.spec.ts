import { generateKeyPairSigner, getBase58Decoder } from '@solana/kit';
import { parseKeypairSecret } from './keys.js';

describe('parseKeypairSecret', () => {
  const bytes = Uint8Array.from({ length: 64 }, (_, i) => i);

  it('accepts a JSON byte array', () => {
    expect(parseKeypairSecret(JSON.stringify([...bytes]), 'K')).toEqual(bytes);
  });

  it('accepts base58', () => {
    expect(parseKeypairSecret(getBase58Decoder().decode(bytes), 'K')).toEqual(
      bytes,
    );
  });

  it('rejects wrong lengths and garbage without echoing the secret', () => {
    expect(() => parseKeypairSecret('[1,2,3]', 'GAS')).toThrow(
      'GAS must decode to 64 bytes, got 3',
    );
    expect(() => parseKeypairSecret('0OIl-not-base58', 'GAS')).toThrow(
      'GAS is not valid base58',
    );
    expect(() => parseKeypairSecret('[1,"a"]', 'GAS')).toThrow(
      'GAS must be a JSON array of bytes',
    );
  });

  it('round-trips a real keypair', async () => {
    const signer = await generateKeyPairSigner(true);
    const priv = new Uint8Array(
      await crypto.subtle.exportKey('pkcs8', signer.keyPair.privateKey),
    ).slice(-32);
    const pub = new Uint8Array(
      await crypto.subtle.exportKey('raw', signer.keyPair.publicKey),
    );
    const full = new Uint8Array([...priv, ...pub]);
    expect(parseKeypairSecret(JSON.stringify([...full]), 'K')).toEqual(full);
  });
});
