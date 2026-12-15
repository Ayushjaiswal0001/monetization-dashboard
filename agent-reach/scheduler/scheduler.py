#!/usr/bin/env python3
"""
Content Scheduling Module for Agent-Reach
Cron-style job definitions for automated posting
"""

import os
import json
from typing import Dict, List, Optional, Any, Tuple
from dataclasses import dataclass, field
from datetime import datetime, timedelta
import re
import asyncio
from enum import Enum


class SchedulePattern(Enum):
    """Predefined schedule patterns"""
    IMMEDIATE = '0 * * * *'  # Every minute
    HOURLY = '0 * * * *'
    EVERY_2_HOURS = '0 */2 * * *'
    EVERY_6_HOURS = '0 */6 * * *'
    DAILY_00 = '0 0 * * *'
    DAILY_06 = '0 6 * * *'
    DAILY_12 = '0 12 * * *'
    DAILY_18 = '0 18 * * *'
    DAILY_22 = '0 22 * * *'
    WEEKDAYS_09 = '0 9 * * 1-5'
    WEEKDAYS_17 = '0 17 * * 1-5'
    WEEKENDS = '0 10 * * 6,0'
    MONDAYS_10 = '0 10 * * 1'
    FRIDAYS_15 = '0 15 * * 5'
    MONTHLY_1ST = '0 8 1 * *'
    QUARTERLY = '0 8 1 1,4,7,10 *'


@dataclass
class ScheduleDefinition:
    """A cron-style schedule definition"""
    expression: str
    timezone: str = 'UTC'
    enabled: bool = True
    description: str = ''
    last_run: Optional[datetime] = None
    next_run: Optional[datetime] = None
    run_count: int = 0
    error_count: int = 0


@dataclass
class Job:
    """A scheduled job definition"""
    name: str
    task: callable
    schedule: ScheduleDefinition
    enabled: bool = True
    options: Dict[str, Any] = field(default_factory=dict)
    last_run: Optional[datetime] = None
    next_run: Optional[datetime] = None
    run_count: int = 0
    error_count: int = 0
    retry_count: int = 0
    max_retries: int = 3
    overlap: bool = False
    conditions: List[Dict] = field(default_factory=list)
    on_success: Optional[callable] = None
    on_error: Optional[callable] = None


class CronParser:
    """Parse and evaluate cron expressions"""

    WEEKDAYS = {
        '0': 'sunday', '1': 'monday', '2': 'tuesday', '3': 'wednesday',
        '4': 'thursday', '5': 'friday', '6': 'saturday'
    }

    def __init__(self, expression: str):
        self.expression = expression
        self.minute, self.hour, self.day, self.month, self.weekday = expression.split()

    def next_run(self, from_time: Optional[datetime] = None) -> datetime:
        """Calculate next run time"""
        now = from_time or datetime.now()
        next_run = now.replace(minute=0, second=0, microsecond=0)

        # Parse minute field
        minute_range = self._parse_field(self.minute, 0, 59)
        hour_range = self._parse_field(self.hour, 0, 23)
        day_range = self._parse_field(self.day, 1, 31)
        month_range = self._parse_field(self.month, 1, 12)
        weekday_range = self._parse_field(self.weekday, 0, 6)

        # Find next matching minute
        if self._is_wildcard(self.minute):
            next_minute = now.minute
        else:
            matching_minutes = [m for m in minute_range if m > now.minute]
            next_minute = matching_minutes[0] if matching_minutes else minute_range[0]

        if next_minute <= now.minute and next_minute == minute_range[0]:
            # Need to advance hour
            next_run = next_run.replace(minute=next_minute) + timedelta(hours=1)
        else:
            next_run = next_run.replace(minute=next_minute)

        return next_run

    def _parse_field(self, field: str, min_val: int, max_val: int) -> List[int]:
        """Parse a cron field value"""
        if self._is_wildcard(field):
            return list(range(min_val, max_val + 1))

        if field.startswith('*/'):
            step = int(field[2:])
            return list(range(min_val, max_val + 1, step))

        if '-' in field:
            start, end = map(int, field.split('-'))
            return list(range(start, end + 1))

        if ',' in field:
            return [int(x) for x in field.split(',')]

        return [int(field)]

    def _is_wildcard(self, field: str) -> bool:
        return field in ['*', '']


class Scheduler:
    """Main scheduler for managing jobs"""

    def __init__(self, timezone: str = 'UTC'):
        self.jobs: Dict[str, Job] = {}
        self.active_jobs: List[Job] = []
        self.timezone = timezone
        self._running = False
        self._loop: Optional[asyncio.AbstractEventLoop] = None

    def add_job(self, name: str, task: callable, schedule: str,
                enabled: bool = True, options: Optional[Dict] = None,
                conditions: Optional[List[Dict]] = None,
                on_success: Optional[callable] = None,
                on_error: Optional[callable] = None) -> Job:
        """Add a new scheduled job"""
        schedule_def = self._create_schedule(schedule, options or {})

        job = Job(
            name=name,
            task=task,
            schedule=schedule_def,
            enabled=enabled,
            options=options or {},
            conditions=conditions or [],
            on_success=on_success,
            on_error=on_error
        )

        job.next_run = schedule_def.next_run or datetime.now()
        self.jobs[name] = job

        if enabled:
            self.active_jobs.append(job)

        return job

    def _create_schedule(self, expression: str, options: Dict) -> ScheduleDefinition:
        """Create schedule definition from expression or template"""
        # Check if it's a template name
        templates = {p.name.value: p.value for p in SchedulePattern}

        if expression in templates:
            cron_expr = templates[expression]
        else:
            cron_expr = expression

        parser = CronParser(cron_expr)
        next_run = parser.next_run()

        return ScheduleDefinition(
            expression=cron_expr,
            timezone=options.get('timezone', self.timezone),
            enabled=options.get('enabled', True),
            description=options.get('description', ''),
            next_run=next_run
        )

    def remove_job(self, name: str) -> bool:
        """Remove a job by name"""
        if name in self.jobs:
            del self.jobs[name]
            self.active_jobs = [j for j in self.active_jobs if j.name != name]
            return True
        return False

    def enable_job(self, name: str) -> bool:
        """Enable a job"""
        job = self.jobs.get(name)
        if job:
            job.enabled = True
            job.next_run = self._calculate_next_run(job)
            if job not in self.active_jobs:
                self.active_jobs.append(job)
            return True
        return False

    def disable_job(self, name: str) -> bool:
        """Disable a job"""
        job = self.jobs.get(name)
        if job:
            job.enabled = False
            self.active_jobs = [j for j in self.active_jobs if j.name != name]
            return True
        return False

    def get_due_jobs(self, now: Optional[datetime] = None) -> List[Job]:
        """Get jobs that are due for execution"""
        now = now or datetime.now()
        return [j for j in self.active_jobs
                if j.next_run and j.next_run <= now and j.enabled]

    def _calculate_next_run(self, job: Job) -> datetime:
        """Calculate next run time for a job"""
        parser = CronParser(job.schedule.expression)
        next_run = parser.next_run(job.last_run or datetime.now())

        # Adjust for timezone
        if job.schedule.timezone != 'UTC':
            # Would need proper timezone handling in production
            pass

        return next_run

    async def execute_job(self, name: str, params: Optional[Dict] = None) -> Dict[str, Any]:
        """Execute a scheduled job"""
        job = self.jobs.get(name)
        if not job:
            raise ValueError(f"Job not found: {name}")

        if not job.enabled:
            return {'status': 'skipped', 'reason': 'Job disabled'}

        # Check conditions
        condition_result = await self._check_conditions(job.conditions, params or {})
        if not condition_result['passed']:
            return {'status': 'skipped', 'reason': condition_result.get('reason', 'Condition not met')}

        try:
            job.run_count += 1
            job.last_run = datetime.now()

            result = await job.task(params or {})

            job.next_run = self._calculate_next_run(job)
            job.error_count = 0

            if job.on_success:
                try:
                    await job.on_success(result)
                except Exception:
                    pass

            return {'status': 'success', 'result': result, 'job_id': job.name}

        except Exception as e:
            job.error_count += 1
            job.last_run = datetime.now()

            # Retry logic
            if job.error_count <= job.max_retries and job.retry_count < job.max_retries:
                job.retry_count += 1
                retry_delay = job.retry_count * 5 * 60  # 5min, 10min, 15min...
                job.next_run = datetime.now() + timedelta(seconds=retry_delay)

                if job.on_error:
                    try:
                        await job.on_error(e)
                    except Exception:
                        pass

                return {'status': 'retry', 'error': str(e), 'retry_count': job.retry_count}

            if job.on_error:
                try:
                    await job.on_error(e)
                except Exception:
                    pass

            return {'status': 'failed', 'error': str(e), 'job_id': job.name}

    async def _check_conditions(self, conditions: List[Dict], params: Dict) -> Dict[str, Any]:
        """Check job execution conditions"""
        if not conditions:
            return {'passed': True}

        for condition in conditions:
            result = await self._evaluate_condition(condition, params)
            if not result['passed']:
                return result

        return {'passed': True}

    async def _evaluate_condition(self, condition: Dict, params: Dict) -> Dict[str, Any]:
        """Evaluate a single condition"""
        cond_type = condition.get('type')

        if cond_type == 'time_range':
            return self._check_time_range(condition, params)
        elif cond_type == 'content_type':
            return self._check_content_type(condition, params)
        elif cond_type == 'channel_status':
            return self._check_channel_status(condition, params)
        elif cond_type == 'analytics_threshold':
            return self._check_analytics_threshold(condition, params)
        elif cond_type == 'custom':
            return await self._check_custom_condition(condition, params)

        return {'passed': True, 'reason': f'Unknown condition type: {cond_type}'}

    def _check_time_range(self, condition: Dict, params: Dict) -> Dict[str, Any]:
        """Check if current time is within specified range"""
        field = condition.get('field', 'hour')
        operator = condition.get('operator', 'within')
        value = condition.get('value')

        now = datetime.now()

        if field == 'hour':
            current = now.hour
        elif field == 'minute':
            current = now.minute
        else:
            return {'passed': True}

        if operator == 'within':
            start, end = value.split('-')
            if int(start) <= current < int(end):
                return {'passed': True}
            return {'passed': False, 'reason': f'Outside time range {value}'}

        elif operator == 'not_within':
            start, end = value.split('-')
            if not (int(start) <= current < int(end)):
                return {'passed': True}
            return {'passed': False, 'reason': f'Within excluded time range {value}'}

        return {'passed': True}

    def _check_content_type(self, condition: Dict, params: Dict) -> Dict[str, Any]:
        """Check content type condition"""
        field = condition.get('field', 'content_type')
        operator = condition.get('operator', 'equals')
        value = condition.get('value')

        content_type = params.get(field, 'general')
        value_list = value if isinstance(value, list) else [value]

        if operator == 'equals':
            if content_type in value_list:
                return {'passed': True}
            return {'passed': False, 'reason': f'Content type {content_type} not in {value_list}'}

        elif operator == 'not_equals':
            if content_type not in value_list:
                return {'passed': True}
            return {'passed': False, 'reason': f'Content type {content_type} matches excluded value'}

        return {'passed': True}

    def _check_channel_status(self, condition: Dict, params: Dict) -> Dict[str, Any]:
        """Check channel status condition"""
        field = condition.get('field', 'status')
        operator = condition.get('operator', 'equals')
        value = condition.get('value')

        status = params.get(field, 'active')
        value_list = value if isinstance(value, list) else [value]

        if operator == 'equals' and status in value_list:
            return {'passed': True}
        elif operator == 'in' and status in value_list:
            return {'passed': True}

        return {'passed': False, 'reason': f'Channel status {status} does not match'}

    def _check_analytics_threshold(self, condition: Dict, params: Dict) -> Dict[str, Any]:
        """Check analytics threshold condition"""
        field = condition.get('field')
        operator = condition.get('operator', '>=')
        value = condition.get('value')

        metric_value = params.get(field, 0)

        ops = {
            '>=': lambda a, b: a >= b,
            '>': lambda a, b: a > b,
            '<=': lambda a, b: a <= b,
            '<': lambda a, b: a < b,
            '==': lambda a, b: a == b,
            '!=': lambda a, b: a != b
        }

        op_func = ops.get(operator, ops['>='])
        if op_func(metric_value, value):
            return {'passed': True}

        return {'passed': False, 'reason': f'{field} {metric_value} {operator} {value} not met'}

    async def _check_custom_condition(self, condition: Dict, params: Dict) -> Dict[str, Any]:
        """Check custom condition"""
        check_func = condition.get('check')
        if callable(check_func):
            try:
                result = check_func(params)
                if isinstance(result, dict):
                    return result
                return {'passed': bool(result)}
            except Exception as e:
                return {'passed': False, 'reason': str(e)}
        return {'passed': True}

    def list_jobs(self, enabled: Optional[bool] = None, status: Optional[str] = None) -> List[Dict]:
        """List all jobs, optionally filtered"""
        jobs = list(self.jobs.values())

        if enabled is not None:
            jobs = [j for j in jobs if j.enabled == enabled]

        if status:
            jobs = [j for j in jobs if hasattr(j, 'status') and j.status == status]

        return [
            {
                'id': j.name,
                'name': j.name,
                'enabled': j.enabled,
                'nextRun': j.next_run.isoformat() if j.next_run else None,
                'lastRun': j.last_run.isoformat() if j.last_run else None,
                'runCount': j.run_count,
                'errorCount': j.error_count
            }
            for j in jobs
        ]

    async def run_pending(self) -> List[Dict[str, Any]]:
        """Run all due jobs"""
        due_jobs = self.get_due_jobs()
        results = []

        for job in due_jobs:
            result = await self.execute_job(job.name)
            results.append(result)

        return results

    def stop(self):
        """Stop the scheduler"""
        self._running = False
        for job in self.active_jobs:
            job.enabled = False

    async def start(self):
        """Start the scheduler loop"""
        self._running = True
        await self._run_loop()

    async def _run_loop(self):
        """Main scheduler loop"""
        while self._running:
            try:
                await self.run_pending()
                await asyncio.sleep(60)  # Check every minute
            except Exception as e:
                print(f"Scheduler error: {e}")
                await asyncio.sleep(60)


class ContentScheduler:
    """Higher-level content scheduling interface"""

    def __init__(self, scheduler: Optional[Scheduler] = None):
        self.scheduler = scheduler or Scheduler()
        self.content_catalog: Dict[str, ContentItem] = {}

    def add_content(self, content_id: str, content: Dict) -> ContentItem:
        """Add content to catalog"""
        item = ContentItem(
            id=content_id,
            media_url=content.get('media_url', ''),
            caption=content.get('caption', ''),
            format=content.get('format', '16:9'),
            duration=content.get('duration'),
            hashtags=content.get('hashtags', []),
            topics=content.get('topics', []),
            quality_score=content.get('quality_score', 0.0),
            metadata=content
        )
        self.content_catalog[content_id] = item
        return item

    async def schedule_distribution(self, content_id: str, platforms: List[str],
                                    schedule_config: Optional[Dict] = None) -> List[Dict]:
        """Schedule content distribution to multiple platforms"""
        content = self.content_catalog.get(content_id)
        if not content:
            raise ValueError(f"Content not found: {content_id}")

        schedule_config = schedule_config or {}
        distribution_plan = []
        base_time = schedule_config.get('base_time', datetime.now() + timedelta(hours=1))

        for i, platform in enumerate(platforms):
            delay_hours = schedule_config.get('delays', {}).get(platform, i)
            scheduled_time = base_time + timedelta(hours=delay_hours)

            # Create cron expression for scheduled time
            cron_expr = f"{scheduled_time.minute} {scheduled_time.hour} * * *"

            distribution_task = {
                'id': f'dist_{content_id}_{platform}',
                'content_id': content_id,
                'platform': platform,
                'scheduledTime': scheduled_time.isoformat(),
                'status': 'scheduled',
                'priority': schedule_config.get('priority', 'normal')
            }

            distribution_plan.append(distribution_task)

            # Add job to scheduler
            job = await self.scheduler.add_job(
                name=distribution_task['id'],
                task=self._execute_distribution,
                schedule=cron_expr,
                options={'content_id': content_id, 'platform': platform},
                enabled=True
            )

        return distribution_plan

    async def _execute_distribution(self, params: Dict) -> Dict[str, Any]:
        """Execute distribution task (placeholder)"""
        content_id = params.get('content_id')
        platform = params.get('platform')

        # In production, this would call the appropriate distribution adapter
        print(f"Distribution: {content_id} -> {platform}")

        return {
            'status': 'distributed',
            'content_id': content_id,
            'platform': platform,
            'published_at': datetime.now().isoformat()
        }

    def get_distribution_history(self, content_id: str, days: int = 30) -> List[Dict]:
        """Get distribution history for content"""
        cutoff = datetime.now() - timedelta(days=days)

        jobs = self.scheduler.list_jobs()
        history = [
            j for j in jobs
            if j.get('id', '').startswith(f'dist_{content_id}')
            and j.get('lastRun')
            and datetime.fromisoformat(j['lastRun']) >= cutoff
        ]

        return sorted(history, key=lambda x: x.get('lastRun', ''), reverse=True)


@dataclass
class ContentItem:
    """Content item for scheduling"""
    id: str
    media_url: str
    caption: str
    format: str
    duration: Optional[int] = None
    hashtags: List[str] = field(default_factory=list)
    topics: List[str] = field(default_factory=list)
    quality_score: float = 0.0
    metadata: Dict[str, Any] = field(default_factory=dict)


# Predefined schedule templates
SCHEDULE_TEMPLATES = {
    'IMMEDIATE': SchedulePattern.IMMEDIATE.value,
    'HOURLY': SchedulePattern.HOURLY.value,
    'EVERY_2_HOURS': SchedulePattern.EVERY_2_HOURS.value,
    'DAILY_00': SchedulePattern.DAILY_00.value,
    'DAILY_09': SchedulePattern.DAILY_06.value,
    'DAILY_12': SchedulePattern.DAILY_12.value,
    'DAILY_18': SchedulePattern.DAILY_18.value,
    'WEEKDAYS_09': SchedulePattern.WEEKDAYS_09.value,
    'WEEKDAYS_17': SchedulePattern.WEEKDAYS_17.value,
    'WEEKENDS': SchedulePattern.WEEKENDS.value,
    'MONDAYS_10': SchedulePattern.MONDAYS_10.value,
    'FRIDAYS_15': SchedulePattern.FRIDAYS_15.value,
    'MONTHLY_1ST': SchedulePattern.MONTHLY_1ST.value,
    'QUARTERLY': SchedulePattern.QUARTERLY.value
}


def main():
    """CLI entry point"""
    import argparse
    parser = argparse.ArgumentParser(description='Content scheduler')
    parser.add_argument('--list-jobs', action='store_true', help='List all jobs')
    parser.add_argument('--test-schedule', type=str, help='Test schedule expression')

    args = parser.parse_args()

    scheduler = Scheduler()

    if args.list_jobs:
        jobs = scheduler.list_jobs()
        print(json.dumps(jobs, indent=2))

    if args.test_schedule:
        parser_obj = CronParser(args.test_schedule)
        next_run = parser_obj.next_run()
        print(f"Next run: {next_run.isoformat()}")


if __name__ == '__main__':
    main()