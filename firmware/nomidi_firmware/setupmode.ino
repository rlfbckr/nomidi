
/*

  LED      *    *    *    *    *    *    *    *    *    *

  Pot0     o    o    o    o    o    o    o    o    o    o

  Pot1     o    o    o    o    o    o    o    o    o    o

  Button1  x    x    x    x    x    x    x    x    x    x

  Slider   -    -    -    -    -    -    -    -    -    -
           |    |    |    |    |    |    |    |    |    |
           |    |    |    |    |    |    |    |    |    |
           |    |    |    |    |    |    |    |    |    |
           |    |    |    |    |    |    |    |    |    |
           |    |    |    |    |    |    |    |    |    |
           |    |    |    |    |    |    |    |    |    |
           |    |    |    |    |    |    |    |    |    |
           -    -    -    -    -    -    -    -    -    -
  Button0  x    x    x    x    x    x    x    x    x    x

          [m]  Swi  Pre  Nxt                           [m]

  [m] 0 + 9 held together for 2 s: enter / leave setup mode
  Swi: next menu item   Pre / Nxt: decrease / increase value

           0    1    2    3    4    5    6    7    8    9

*/

void setupMode() {
  if (BUTTON_SWI) {
    setup_pos = (setup_pos + 1) % setup_pos_max;
  }
  switch (setup_pos) {
    case 0: snprintf((char *)segmentData, sizeof(segmentData), "0 setup   ");
      break;
    case 1:
      if (BUTTON_PRE || BUTTON_NXT) {
        setup_brighness = constrain(setup_brighness + (BUTTON_NXT ? 5 : -5), 5, 100);
        sevseg.setBrightness(setup_brighness);
      }
      snprintf((char *)segmentData, sizeof(segmentData), "1 bri %-4i", setup_brighness);
      break;
  }

  // reset buttons
  BUTTON_SWI = false;
  BUTTON_PRE = false;
  BUTTON_NXT = false;
}
