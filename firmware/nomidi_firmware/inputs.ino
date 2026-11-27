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


void readInputs() {
  //  delayMicroseconds(20);
  for (int i = 0; i < 10 ; i++) {
    // int i = readinputtick % 10;
    // POT 0
    // POT0_RAW[i] = 1000; //(POT0_RAW[i] * (1.0 - inputValueSmoothing) + (mux_pot0.read(9 - i) - inputValueSmoothing));
    int tmp_pot0 = map(constrain((mux_pot0.read(9 - i) * inputValueGain), inputValueLowCut , inputValueHighCut), inputValueLowCut , inputValueHighCut, 0 , 4095);
    //  int tmp_pot0 = map(constrain((POT0_RAW[i] * inputValueGain), inputValueLowCut , inputValueHighCut), inputValueLowCut , inputValueHighCut, 0 , 4095);
    if (abs(tmp_pot0 - POT0_VALUES[i]) >= POT0_HYS[i]) {
      POT0_VALUES[i] = tmp_pot0;
      if (POT0_HYS[i] > inputHysteresisMin) {
        POT0_HYS[i]--;
        POT0_HYS_LAST_CHANGE[i] = millis();
      }
    }
    if ((millis() - POT0_HYS_LAST_CHANGE[i]) > inputHysteresisIntervall) {
      if (POT0_HYS[i] < inputHysteresisMax) {
        POT0_HYS[i]++;
      }
    }
  }

  delayMicroseconds(20);
  for (int i = 0; i < 10 ; i++) {
    // POT 1
    POT1_RAW[i] = POT1_RAW[i] * (1.0 - inputValueSmoothing) + mux_pot1.read(9 - i) * inputValueSmoothing;
    int tmp_pot1 = map(constrain((POT1_RAW[i] * inputValueGain), inputValueLowCut , inputValueHighCut), inputValueLowCut , inputValueHighCut, 0 , 4095);

    //  int tmp_pot1 = map(constrain((mux_pot1.read(9 - i) * inputValueGain), inputValueLowCut , inputValueHighCut), inputValueLowCut , inputValueHighCut, 0 , 4095);
    if (abs(tmp_pot1 - POT1_VALUES[i]) >= POT1_HYS[i]) {
      POT1_VALUES[i] = tmp_pot1;
      if (POT1_HYS[i] > inputHysteresisMin) {
        POT1_HYS[i]--;
        POT1_HYS_LAST_CHANGE[i] = millis();
      }
    }
    if ((millis() - POT1_HYS_LAST_CHANGE[i]) > inputHysteresisIntervall) {
      if (POT1_HYS[i] < inputHysteresisMax) {
        POT1_HYS[i]++;
      }
    }
  }
  delayMicroseconds(20);
  for (int i = 0; i < 10 ; i++) {
    // FADER
    int tmp_fader = map(constrain((mux_fader.read(9 - i) * inputValueGain), inputValueLowCut , inputValueHighCut), inputValueLowCut , inputValueHighCut, 0 , 4095);
    if (abs(tmp_fader - FADER_VALUES[i]) >= FADER_HYS[i]) {
      FADER_VALUES[i] = tmp_fader;
      if (FADER_HYS[i] > inputHysteresisMin) {
        FADER_HYS[i]--;
        FADER_HYS_LAST_CHANGE[i] = millis();
      }
    }
    if ((millis() - FADER_HYS_LAST_CHANGE[i]) > inputHysteresisIntervall) {
      if (FADER_HYS[i] < inputHysteresisMax) {
        FADER_HYS[i]++;
      }
    }

  }
  // Serial.println();
  delayMicroseconds(10);

  for (int i = 0; i < 10 ; i++) {
    BUTTON1_VALUES_LAST[i] = BUTTON1_VALUES[i];
    BUTTON0_VALUES_LAST[i] = BUTTON0_VALUES[i];
    if (mux_button0.read(9 - i) > inputButtonThreshold) {
      BUTTON0_VALUES[i] = 1;
    } else {
      BUTTON0_VALUES[i] = 0;
    }

    if (mux_button1.read(9 - i) > inputButtonThreshold) {
      BUTTON1_VALUES[i] = 1;
    } else {
      BUTTON1_VALUES[i] = 0;
    }

    if (BUTTON0_VALUES_LAST[i] == 0 && BUTTON0_VALUES[i] == 1) {
      BUTTON0_PUSHTIME_START[i] = millis();
    }

    if (BUTTON1_VALUES_LAST[i] == 0 && BUTTON1_VALUES[i] == 1) {
      BUTTON1_PUSHTIME_START[i] = millis();
    }

    if (BUTTON0_VALUES_LAST[i] == 1 && BUTTON0_VALUES[i] == 0) {
      BUTTON0_PUSHTIME[i] = millis() - BUTTON0_PUSHTIME_START[i];
      LOG("BUTTON0_PUSHTIME[%d] = %ld\n", i, BUTTON0_PUSHTIME[i]);
    }

    if (BUTTON1_VALUES_LAST[i] == 1 && BUTTON1_VALUES[i] == 0) {
      BUTTON1_PUSHTIME[i] = millis() - BUTTON1_PUSHTIME_START[i];
      LOG("BUTTON1_PUSHTIME[%d] = %ld\n", i, BUTTON1_PUSHTIME[i]);
    }
  }

  // setup mode toggle: bottom buttons 0 and 9 held together for 2 s.
  // Fires once while held; re-arms only after both are released.
  static bool setupComboLatched = false;
  bool setupComboHeld = BUTTON0_VALUES[0] && BUTTON0_VALUES[9] &&
                        millis() - BUTTON0_PUSHTIME_START[0] > 2000 &&
                        millis() - BUTTON0_PUSHTIME_START[9] > 2000;
  if (setupComboHeld && !setupComboLatched) {
    setupComboLatched = true;
    _SETUPMODE_ = !_SETUPMODE_;
    if (!_SETUPMODE_) {
      sprintf(segmentData, "--NoMidi--");
    }
  }
  if (!BUTTON0_VALUES[0] && !BUTTON0_VALUES[9]) {
    setupComboLatched = false;
  }
  // setup mode buttons: always consume the press, only act on it in setup mode
  if (BUTTON0_PUSHTIME[1] > 10) {
    BUTTON0_PUSHTIME[1] = 0;
    if (_SETUPMODE_) BUTTON_SWI = true;
  }
  if (BUTTON0_PUSHTIME[2] > 10) {
    BUTTON0_PUSHTIME[2] = 0;
    if (_SETUPMODE_) BUTTON_PRE = true;
  }
  if (BUTTON0_PUSHTIME[3] > 10) {
    BUTTON0_PUSHTIME[3] = 0;
    if (_SETUPMODE_) BUTTON_NXT = true;
  }

  delayMicroseconds(10);
}
