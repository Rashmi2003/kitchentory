
import { useEffect, useRef, useState } from 'react';
import {
  Html5Qrcode,
  Html5QrcodeSupportedFormats
} from 'html5-qrcode';
import type { InventoryItem } from './completeLogic';

type Props = {
  add: (item: InventoryItem) => void;
};

export default function BarcodeScanner({ add }: Props) {
  const scanner = useRef<Html5Qrcode | null>(null);
  const starting = useRef<Promise<unknown> | null>(null);
  const detected = useRef(false);
  const mounted = useRef(true);

  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [expiration, setExpiration] = useState('');
  const [location, setLocation] =
    useState<InventoryItem['location']>('Pantry');

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Stop the camera when leaving the scanner page.
  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;

      const current = scanner.current;

      if (current) {
        Promise.resolve(starting.current)
          .catch(() => {})
          .then(async () => {
            if (current.isScanning) {
              await current.stop();
            }
          })
          .catch(console.error);
      }
    };
  }, []);

  // Search for a food product using its barcode.
  async function lookup(barcode: string) {
    const value = barcode.trim();

    setError('');
    setMessage('');
    setName('');

    if (!/^\d{8}$|^\d{12}$|^\d{13}$/.test(value)) {
      setError('Enter a valid food barcode.');
      return;
    }

    // Preserve the original demonstration barcode.
    if (value === '012345678905') {
      setName('Campus Tomato Sauce');
      setMessage('Demo product found.');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(value)}?fields=product_name`
      );

      const data = await response.json();

      if (data.status === 1 && data.product?.product_name) {
        setName(data.product.product_name);
        setMessage('Product found!');
      } else {
        setError('Product not found. Enter its name manually.');
      }
    } catch {
      setError('Product lookup unavailable. Enter its name manually.');
    } finally {
      setLoading(false);
    }
  }

  // Stop the camera.
  async function stopCamera() {
    try {
      if (starting.current) {
        await starting.current;
      }

      if (scanner.current?.isScanning) {
        await scanner.current.stop();
      }

      scanner.current?.clear();
      scanner.current = null;

      if (mounted.current) {
        setCamera(false);
      }
    } catch {
      if (mounted.current) {
        setError('Unable to stop the camera.');
      }
    }
  }

  // Start the camera.
  async function startCamera() {
    if (camera || busy || scanner.current) return;

    setError('');
    setMessage('');
    setBusy(true);
    detected.current = false;

    try {
      const reader = new Html5Qrcode('food-reader', {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8
        ],
        verbose: false
      });

      scanner.current = reader;

      starting.current = reader.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 250, height: 120 }
        },
        async (decodedText) => {
          if (detected.current || !mounted.current) return;

          detected.current = true;
          setCode(decodedText);

          await stopCamera();

          if (mounted.current) {
            await lookup(decodedText);
          }
        },
        () => {}
      );

      await starting.current;

      if (mounted.current && !detected.current) {
        setCamera(true);
        setMessage('Place a food barcode in front of the camera.');
      }
    } catch (err) {
  scanner.current = null;

  console.error('Camera error:', err);

  if (mounted.current) {
    setError(
      'Camera error: ' +
      (err instanceof Error ? err.message : String(err))
    );
  }
    } finally {
      starting.current = null;

      if (mounted.current) {
        setBusy(false);
      }
    }
  }

  // Add the food to the existing inventory.
  function submit() {
    setError('');

    if (!name.trim()) {
      setError('Enter a product name.');
      return;
    }

    const amount = Number(quantity);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Quantity must be greater than zero.');
      return;
    }

    add({
      id: crypto.randomUUID(),
      name: name.trim(),
      category: 'Scanned item',
      quantity: amount,
      quantityUnit: 'items',
      location,
      barcode: code.trim() || undefined,
      expiration: expiration || undefined,
      estimated: false,
      status: 'active',
      householdId: 'spartan-shared-kitchen',
      updatedAt: new Date().toISOString()
    });

    setMessage(`${name.trim()} added to inventory.`);

    setCode('');
    setName('');
    setQuantity('1');
    setExpiration('');
  }

  return (
    <div className="content scanner-page">
      <section className="panel">

        <h2>Live barcode scanner</h2>

        <div
          id="food-reader"
          style={{
            width: '100%',
            maxWidth: '500px',
            margin: '15px auto'
          }}
        />

        <div className="scanner-form">

          {camera ? (
            <button
              className="danger"
              onClick={stopCamera}
            >
              Stop camera
            </button>
          ) : (
            <button
              className="primary"
              disabled={busy || loading}
              onClick={startCamera}
            >
              {busy ? 'Opening camera...' : 'Start camera'}
            </button>
          )}

          <label>
            Barcode
            <input
              value={code}
              disabled={loading || camera || busy}
              onChange={e => setCode(e.target.value)}
              placeholder="Scan or enter barcode"
            />
          </label>

          <button
            className="ghost"
            disabled={loading || camera || busy}
            onClick={() => lookup(code)}
          >
            {loading ? 'Searching...' : 'Look up'}
          </button>

          <label>
            Product name
            <input
              value={name}
              disabled={loading}
              onChange={e => setName(e.target.value)}
              placeholder="Enter product name"
            />
          </label>

          <label>
            Quantity
            <input
              type="number"
              min="1"
              value={quantity}
              onChange={e => setQuantity(e.target.value)}
            />
          </label>

          <label>
            Storage location
            <select
              value={location}
              onChange={e =>
                setLocation(
                  e.target.value as InventoryItem['location']
                )
              }
            >
              <option>Pantry</option>
              <option>Refrigerator</option>
              <option>Freezer</option>
              <option>Other</option>
            </select>
          </label>

          <label>
            Expiration date
            <input
              type="date"
              value={expiration}
              onChange={e => setExpiration(e.target.value)}
            />
          </label>

          <button
            className="primary"
            disabled={loading || camera || busy}
            onClick={submit}
          >
            Add to inventory
          </button>

        </div>

        {error && (
          <div className="error">{error}</div>
        )}

        {message && (
          <div className="success">{message}</div>
        )}

      </section>
    </div>
  );
}

