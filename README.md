# One Piece hands

The phone page of a One Piece Card Game simulator that two people play on one screen. The computer shows the table, and each player, the
Pirate and the Marine, holds their hand on their own phone.

This page does nothing by itself: it needs the simulator, which runs on the computer and is not in this repository. When a game for two
phones starts there, the big screen shows a QR code for each player. Scan yours with the camera of the phone, and your hand opens here.

## How it works

- The code holds a random key. With it the phone and the computer find each other through public [ntfy](https://ntfy.sh) servers,
  which only see random names and encrypted text.
- From then on the two talk to each other directly (WebRTC), usually without leaving the Wi-Fi. The cards and their pictures come that
  way. None of them are stored here or on any server.
- To find the way to each other, both ask a public STUN server of Google or Cloudflare for their own address.

## If the phone does not connect

- The phone and the computer need the internet, and should be in the same Wi-Fi. A Wi-Fi for guests often keeps devices apart.
- Switch off a VPN on either of them.

The files are written by the simulator (`npm run phone-page`), so changes made here are lost with the next version.

This is a fan project. It has nothing to do with Bandai, Shueisha or Toei Animation.
