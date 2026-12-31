'use strict';
/* Workers는 언제나 UTC로 돈다. 오늘 날짜, 예약 자동화, 수식이 한국 시각으로 움직이도록
   getHours, setDate, new Date(년, 월, 일)처럼 '그 지역 시각'을 쓰는 것만 +9시간으로 바꾼 Date를 만든다.
   한국은 서머타임이 없어 차이가 늘 같다. */
const OFF = 9 * 36e5,
  Base = Date;
class SeoulDate extends Base {
  constructor(...a) {
    if (a.length > 1) super(Base.UTC(...a) - OFF);
    else super(...a);
  }
  getTimezoneOffset() {
    return -OFF / 6e4;
  }
}
for (const k of ['FullYear', 'Month', 'Date', 'Day', 'Hours', 'Minutes', 'Seconds', 'Milliseconds']) {
  SeoulDate.prototype['get' + k] = function () {
    return new Base(+this + OFF)['getUTC' + k]();
  };
  if (k !== 'Day')
    SeoulDate.prototype['set' + k] = function (...a) {
      return this.setTime(new Base(+this + OFF)['setUTC' + k](...a) - OFF);
    };
}
module.exports = { SeoulDate };
