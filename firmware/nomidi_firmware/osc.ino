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

// Character argument for the 7-segment display. Accepts
// - an ASCII code (int/float), e.g. 65 -> 'A'
// - a digit 0-9 (int/float); ASCII 0-9 are unprintable control codes anyway
// - a string; its first character is used (Max sends umenu items this way)
// Anything unprintable becomes a blank, so it can't terminate the display string.
char oscChar(OSCMessage &msg, int i) {
  int c = 0;
  if (msg.isInt(i)) {
    c = msg.getInt(i);
  } else if (msg.isFloat(i)) {
    c = (int) msg.getFloat(i);
  } else if (msg.isString(i)) {
    char buf[2] = { 0, 0 };
    msg.getString(i, buf, sizeof(buf));
    return buf[0] >= ' ' && buf[0] <= '~' ? buf[0] : ' ';
  }
  if (c >= 0 && c <= 9) return '0' + c;
  return c >= ' ' && c <= '~' ? (char) c : ' ';
}

void OSCsetLED(OSCMessage &msg, int addrOffset) {
  int pos = msg.getInt(0);
  int intensity = msg.getInt(1);
#ifdef DEBUG_OSC_MSG
  LOG("> /nm/setled %d %d\n", pos, intensity);
#endif
  if (pos >= 0 && pos < 10) {
    ledIntesity[pos] = intensity;
  }
}

void OSCset7Seg(OSCMessage &msg, int addrOffset) {
  int pos = msg.getInt(0);
  char letter = oscChar(msg, 1);
#ifdef DEBUG_OSC_MSG
  LOG("> /nm/set7seg %d %c\n", pos, letter);
#endif
  if (pos >= 0 && pos < 10) {
    segmentData[pos] = letter;
  }
}

void OSCset7SegAll(OSCMessage &msg, int addrOffset) {
  int n = min(msg.size(), 10);
  for (int i = 0; i < n; i++) {
    segmentData[i] = oscChar(msg, i);
  }
}

void sendInputsOSC() {
  OSCBundle bndl  ;
  for (int i = 0; i < 10; i++) {
    if (FADER_VALUES[i] != FADER_VALUES_LAST[i]) {
      bndl.add("/nm/f").add((int) i).add((int) FADER_VALUES[i]);
      FADER_VALUES_LAST[i] = FADER_VALUES[i];
    }
    if (POT0_VALUES[i] != POT0_VALUES_LAST[i]) {
      bndl.add("/nm/p0").add((int) i).add((int) POT0_VALUES[i]);
      POT0_VALUES_LAST[i] = POT0_VALUES[i];
    }
    if (POT1_VALUES[i] != POT1_VALUES_LAST[i]) {
      bndl.add("/nm/p1").add((int) i).add((int) POT1_VALUES[i]);
      POT1_VALUES_LAST[i] = POT1_VALUES[i];
    }
    if (BUTTON0_VALUES[i] != BUTTON0_VALUES_LAST_SEND[i]) {
      bndl.add("/nm/b0").add((int) i).add((int) BUTTON0_VALUES[i]);
      BUTTON0_VALUES_LAST_SEND[i] = BUTTON0_VALUES[i];
    }
    if (BUTTON1_VALUES[i] != BUTTON1_VALUES_LAST_SEND[i]) {
      bndl.add("/nm/b1").add((int) i).add((int) BUTTON1_VALUES[i]);
      BUTTON1_VALUES_LAST_SEND[i] = BUTTON1_VALUES[i];
    }
  }
  if (bndl.size() > 0) {
#ifdef USE_SLIP_SERIAL
    SLIPSerial.beginPacket();
    bndl.send(SLIPSerial);
    SLIPSerial.endPacket();
#endif
#ifdef USE_ETHERNET
    Udp.beginPacket(serverIP, serverPort);
    bndl.send(Udp);
    Udp.endPacket();
#endif
  }
  bndl.empty();

}
