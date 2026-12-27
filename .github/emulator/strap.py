# Temporary: a made-up chest strap on the virtual Bluetooth of the emulator. Reads its orders from the file `strap.cmd`
# ("on" or "off") and writes every second what it did to `strap.log`.
import asyncio, json, os, sys, time
from bumble.core import AdvertisingData
from bumble.device import Device
from bumble.gatt import Service, Characteristic
from bumble.hci import Address
from bumble.transport import open_transport

ADDRESS = Address('F0:F1:F2:F3:F4:F5')

def order():
    try: return open('strap.cmd').read().strip()
    except OSError: return 'on'

async def strap(device, seconds=10**9, base=140):
    sent = 0; bpm = base
    heart = Characteristic('2A37', Characteristic.Properties.NOTIFY, Characteristic.READABLE, bytes([0, 0]))
    device.add_service(Service('180D', [heart]))
    data = AdvertisingData([(AdvertisingData.FLAGS, bytes([6])), (AdvertisingData.COMPLETE_LIST_OF_16_BIT_SERVICE_CLASS_UUIDS, bytes([0x0D, 0x18])), (AdvertisingData.COMPLETE_LOCAL_NAME, b'Proefband')])
    subscribed = set()
    heart.on('subscription', lambda c, notify, indicate: subscribed.add(c.handle) if notify else subscribed.discard(c.handle))
    device.on('connection', lambda c: (print('connected', flush=True), c.on('disconnection', lambda r: (subscribed.discard(c.handle), print('disconnected', r, flush=True)))))
    await device.power_on()
    t0 = time.time(); calling = False
    while time.time() - t0 < seconds:
        on = order() == 'on'
        links = list(device.connections.values())
        try:
            if not on:
                if calling: await device.stop_advertising(); calling = False
                for c in links: await c.disconnect()
            elif not links and not (calling and device.is_advertising):
                await device.start_advertising(advertising_data=bytes(data), auto_restart=False, own_address_type=1); calling = True
            elif links and subscribed:
                # Every beat another number, so that an old one shows.
                bpm = base + int(time.time() - t0) % 20
                await device.notify_subscribers(heart, bytes([0x16, bpm]))
                sent += 1
        except Exception as e:
            print('fault', type(e).__name__, e, flush=True)
        with open('strap.log', 'a') as f: f.write(json.dumps({'t': round(time.time(), 1), 'on': on, 'links': len(links), 'reads': len(subscribed), 'sent': sent, 'bpm': bpm}) + '\n')
        await asyncio.sleep(1)

async def main():
    async with await open_transport(sys.argv[1]) as port:
        await strap(Device.with_hci('Proefband', ADDRESS, port.source, port.sink))

if __name__ == '__main__': asyncio.run(main())
