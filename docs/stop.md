# `stop` — Stop Running Timer

Stops the currently running timer. No arguments needed — it auto-detects the running entry.

## Usage

```bash
tgp stop
```

## Output

With a running timer:

```text
Stopped: Fixing login bug [Dev-Pilot] (1h15m)
```

Without a running timer:

```text
No running timer.
```

If the timer starts later than your system clock, `tgp stop` leaves it running,
prints the following message to stderr and exits with status 1.

```text
Cannot stop timer: its start time is in the future.
Check your system clock or correct the entry's start time.
```
