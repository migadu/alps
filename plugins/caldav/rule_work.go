package alpscaldav

import (
	"time"

	"github.com/teambition/rrule-go"
)

// maxRuleWork bounds what reading one rule may cost the rule library, as
// ruleWork counts it. A plain daily, weekly, monthly or yearly rule reaches
// it after about 2,700 years.
const maxRuleWork = 1_000_000

// ruleWork estimates what reading a rule from one time to a later one costs
// the rule library. The library steps through every period FREQ and
// INTERVAL give, whether or not the period has an occurrence, and examines
// each day of the period, a whole year for a yearly rule, once, and once
// more for each BYSETPOS position. maxRuleSteps counts only the occurrences
// it returns, so it bounds neither.
func ruleWork(options *rrule.ROption, from, to time.Time) int64 {
	if !to.After(from) {
		return 0
	}
	seconds := to.Unix() - from.Unix()
	periods, days := seconds+1, int64(1)
	switch options.Freq {
	case rrule.YEARLY:
		periods, days = int64(to.Year()-from.Year())+1, 366
	case rrule.MONTHLY:
		periods, days = int64((to.Year()-from.Year())*12+int(to.Month())-int(from.Month()))+1, 31
	case rrule.WEEKLY:
		periods, days = seconds/(7*86_400)+1, 7
	case rrule.DAILY:
		periods = seconds/86_400 + 1
	case rrule.HOURLY:
		periods = seconds/3_600 + 1
	case rrule.MINUTELY:
		periods = seconds/60 + 1
	}
	interval := int64(max(options.Interval, 1))
	return ((periods-1)/interval + 1) * days * int64(1+len(options.Bysetpos))
}
