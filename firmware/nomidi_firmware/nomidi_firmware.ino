/*
  This file is part of
  NOMIDI - A OSC based performance controller

  Copyright (c) 2021 by Ralf Baecker <rlfbckr ~AT~ gmail.com>

  This program is free software: you can redistribute it and/or modify
  it under the terms of the GNU General Public License as published by
  the Free Software Foundation, either version 3 of the License, or
  (at your option) any later version.

  This program is distributed in the hope that it will be useful,
  but WITHOUT ANY WARRANTY; without even the implied warranty of
  MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
  GNU General Public License for more details.

  You should have received a copy of the GNU General Public License
  along with this program.  If not, see <http://www.gnu.org/licenses/>.
*/

#include "nomidi.h"
/*
  Borad:      Teensy 4.1
  USB Type:   USB Serial
  CPU Speed:  600 Mhz
*/


void setup() {
#ifdef USE_SLIP_SERIAL
  SLIPSerial.begin(1000000);
#else
  Serial.begin(115200);
  Serial.print("NOMIDI v");
  Serial.println(  _VERSION_);
#endif


  mux_pot0.signalPin(POT0_X, INPUT, ANALOG);
  mux_pot1.signalPin(POT1_X, INPUT, ANALOG);
  mux_fader.signalPin(FADER_X, INPUT, ANALOG);
  mux_button0.signalPin(BUTTON0_X, INPUT, ANALOG);
  mux_button1.signalPin(BUTTON1_X, INPUT, ANALOG);

  bool resistorsOnSegments = false; // 'false' means resistors are on digit pins
  byte hardwareConfig = N_TRANSISTORS  ; // See README.md for options
  bool updateWithDelays = false; // Default 'false' is Recommended
  bool leadingZeros = false; // Use 'true' if you'd like to keep the leading zeros
  bool disableDecPoint = false; // Use 'true' if your decimal point doesn't exist or isn't connected

  sevseg.begin(hardwareConfig, 10, segCathodePins, segAnodePins, resistorsOnSegments, updateWithDelays, leadingZeros, disableDecPoint);
  sevseg.setBrightness(setup_brighness);
  analogReadResolution(12);
  analogReadAveraging(200); // 100 ok
  initLED();
#ifdef USE_ETHERNET
  initEthernet();
#endif
  updateDisplayTimer.begin(updateSevenSegment, 50);
  softPWMTimer.begin(updateSoftPWM, 100);
}

void loop() {
  if (_SETUPMODE_) {
    setupMode();
  }
  if (readInputsChrono.hasPassed(10) ) {
    readInputsChrono.restart();
    readInputs();
  }
  if (sendOSC.hasPassed(30) ) {
    sendOSC.restart();
    sendInputsOSC();
  }

  drawAnimation();

#ifdef USE_ETHERNET
  readUdpOsc();
#endif

#ifdef USE_SLIP_SERIAL
  readSerialOSC();
#endif

}

void routeOSC(OSCMessage &msgIn) {
  if (!msgIn.hasError()) {
    msgIn.route("/nm/set7seg", OSCset7Seg);
    msgIn.route("/nm/set7segall", OSCset7SegAll);
    msgIn.route("/nm/setled", OSCsetLED);
  }
}

void routeOSC(OSCBundle &msgIn) {
  if (!msgIn.hasError()) {
    msgIn.route("/nm/set7seg", OSCset7Seg);
    msgIn.route("/nm/set7segall", OSCset7SegAll);
    msgIn.route("/nm/setled", OSCsetLED);
  }
}

// OSCBundle drops plain messages and OSCMessage can't parse bundles:
// pick the decoder from the first byte ('#bundle' vs. '/address')
void handleOSCPacket(uint8_t *data, int len) {
  if (len <= 0) return;
  if (data[0] == '#') {
    OSCBundle bundle;
    bundle.fill(data, len);
    routeOSC(bundle);
  } else {
    OSCMessage msg;
    msg.fill(data, len);
    routeOSC(msg);
  }
}

#ifdef USE_ETHERNET
void readUdpOsc() {
  static uint8_t buf[1536];
  int msg_size;
  if ((msg_size = Udp.parsePacket()) > 0) {
    int len = Udp.read(buf, min(msg_size, (int)sizeof(buf)));
    handleOSCPacket(buf, len);
  }
}
#endif

#ifdef USE_SLIP_SERIAL
// Non-blocking SLIP (RFC 1055) decoder: consumes what is buffered, keeps a
// partial packet across loop() calls and dispatches on each END byte.
void readSerialOSC() {
  const uint8_t SLIP_END = 0xC0, SLIP_ESC = 0xDB, SLIP_ESC_END = 0xDC, SLIP_ESC_ESC = 0xDD;
  static uint8_t buf[1536];
  static int len = 0;
  static bool escaped = false;
  while (SerialUSB.available() > 0) {
    uint8_t b = SerialUSB.read();
    if (b == SLIP_END) {
      handleOSCPacket(buf, len);
      len = 0;
      escaped = false;
      continue;
    }
    if (escaped) {
      if (b == SLIP_ESC_END) b = SLIP_END;
      else if (b == SLIP_ESC_ESC) b = SLIP_ESC;
      escaped = false;
    } else if (b == SLIP_ESC) {
      escaped = true;
      continue;
    }
    if (len < (int)sizeof(buf)) buf[len++] = b;
  }
}
#endif

// 50 us tick: drives the segment multiplexing / brightness timing;
// the character buffer only needs refreshing once per ms
void updateSevenSegment() {
  static uint8_t tick = 0;
  if (++tick >= 20) {
    tick = 0;
    sevseg.setChars(segmentData);
  }
  sevseg.refreshDisplay();
}
