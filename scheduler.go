package alps

import (
	"sync"
	"time"

	"github.com/migadu/alps/internal/safego"
)

// JobFunc is a function that performs a background task.
type JobFunc func() error

// Scheduler manages periodic background jobs.
type Scheduler struct {
	mu       sync.Mutex
	jobs     map[string]JobFunc
	interval time.Duration
	stop     chan struct{}
	stopOnce sync.Once // guards close(stop)
}

// NewScheduler creates a new job scheduler with the given tick interval.
func NewScheduler(interval time.Duration) *Scheduler {
	return &Scheduler{
		jobs:     make(map[string]JobFunc),
		interval: interval,
		stop:     make(chan struct{}),
	}
}

// Register adds a new job to the scheduler.
func (s *Scheduler) Register(name string, job JobFunc) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.jobs[name] = job
}

// Clear removes all registered jobs.
func (s *Scheduler) Clear() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.jobs = make(map[string]JobFunc)
}

// Start runs the scheduler loop in a background goroutine.
func (s *Scheduler) Start(logger Logger) {
	ticker := time.NewTicker(s.interval)
	go func() {
		// Each job recovers on its own, below; this is for the loop itself,
		// which would otherwise take the process with it.
		defer func() {
			if v := recover(); v != nil {
				logPanic(logger, safego.Recovered("the scheduler loop", v))
			}
		}()
		for {
			select {
			case <-ticker.C:
				s.mu.Lock()
				// Copy jobs to avoid holding the lock during execution
				jobs := make(map[string]JobFunc, len(s.jobs))
				for name, job := range s.jobs {
					jobs[name] = job
				}
				s.mu.Unlock()

				for name, job := range jobs {
					func() {
						defer func() {
							if v := recover(); v != nil {
								logPanic(logger, safego.Recovered("the scheduled job "+name, v))
							}
						}()
						logger.Debugf("Scheduler running job: %s", name)
						if err := job(); err != nil {
							logger.Errorf("Scheduler job '%s' error: %v", name, err)
						} else {
							logger.Debugf("Scheduler job completed: %s", name)
						}
					}()
				}
			case <-s.stop:
				ticker.Stop()
				return
			}
		}
	}()
}

// Stop halts the scheduler loop.
//
// Guarded, because `close` of an already-closed channel panics and Server.Close
// is the kind of method that gets called twice — from a shutdown path and from a
// deferred cleanup. Session.Close solved
// exactly this with a sync.Once and says so in a comment; this had the same
// shape and no guard.
func (s *Scheduler) Stop() {
	s.stopOnce.Do(func() {
		close(s.stop)
	})
}
