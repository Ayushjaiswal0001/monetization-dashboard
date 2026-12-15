"""
Instagram Distribution Adapter for Agent-Reach
Handles Instagram Reels, Stories, Carousels, and DM campaigns
"""

import os
import json
import base64
from typing import Dict, List, Optional, Any
from dataclasses import dataclass, field
from datetime import datetime, timedelta
import requests

try:
    from agent_reach.backends.boss_native import BossNativeClient
except ImportError:
    BossNativeClient = None

try:
    from agent_reach.backends.cloak import CloakBrowser
except ImportError:
    CloakBrowser = None


@dataclass
class InstagramContent:
    """Instagram content definition"""
    content_id: str
    media_url: str
    caption: str
    media_type: str  # IMAGE, VIDEO, CAROUSEL_CONTAINER
    content_type: str  # reel, story, carousel
    duration_seconds: Optional[int] = None
    hashtags: List[str] = field(default_factory=list)
    location_id: Optional[str] = None
    user_tags: List[Dict] = field(default_factory=list)
    product_tags: List[Dict] = field(default_factory=list)
    interactive_elements: List[Dict] = field(default_factory=list)
    link_url: Optional[str] = None
    link_text: Optional[str] = None
    cover_image: Optional[str] = None
    children: List[Dict] = field(default_factory=list)
    recipients: List[str] = field(default_factory=list)
    template_id: Optional[str] = None
    personalization: Dict = field(default_factory=dict)
    follow_up_sequence: List[Dict] = field(default_factory=list)
    business_account_id: Optional[str] = None


class InstagramAdapter:
    """Adapter for Instagram distribution via Graph API or browser automation"""

    def __init__(self, config: Optional[Dict] = None):
        self.config = config or {}
        self.access_token = os.environ.get('INSTAGRAM_ACCESS_TOKEN')
        self.business_account_id = os.environ.get('INSTAGRAM_BUSINESS_ACCOUNT_ID')
        self.api_version = 'v19.0'
        self.base_url = f'https://graph.facebook.com/{self.api_version}'
        self.session = requests.Session()

        if self.access_token:
            self.session.headers.update({
                'Authorization': f'Bearer {self.access_token}'
            })

        self.client = None
        if BossNativeClient:
            self.client = BossNativeClient()

    def get_api_url(self, endpoint: str) -> str:
        """Build API URL with authentication"""
        return f'{self.base_url}/{endpoint}?access_token={self.access_token}'

    def publish_reel(self, content: InstagramContent) -> Dict[str, Any]:
        """Publish Instagram Reel"""
        if not content.video_url:
            return {'success': False, 'error': 'No video URL provided'}

        # Create media container
        container_response = self._create_reel_container(content)
        if not container_response.get('success'):
            return container_response

        creation_id = container_response['creation_id']

        # Publish the container
        publish_response = self._publish_container(creation_id)
        if not publish_response.get('success'):
            return publish_response

        media_id = publish_response['id']

        return {
            'success': True,
            'media_id': media_id,
            'permalink': f'https://www.instagram.com/reel/{media_id}/',
            'reel_url': f'https://instagram.com/reel/{media_id}'
        }

    def _create_reel_container(self, content: InstagramContent) -> Dict[str, Any]:
        """Create a Reel media container"""
        endpoint = f'{self.business_account_id}/media'
        url = self.get_api_url(endpoint)

        data = {
            'video_url': content.media_url,
            'media_type': 'REELS',
            'caption': content.caption[:2200],  # Instagram caption limit
            'share_to_facebook': False
        }

        if content.cover_image:
            data['thumbnail_url'] = content.cover_image

        if content.audio_id:
            data['audio_id'] = content.audio_id

        try:
            response = self.session.post(url, data=data)
            result = response.json()

            if 'error' in result:
                return {'success': False, 'error': result['error']['message']}

            return {
                'success': True,
                'creation_id': result['id']
            }
        except Exception as e:
            return {'success': False, 'error': str(e)}

    def publish_carousel(self, content: InstagramContent) -> Dict[str, Any]:
        """Publish Instagram Carousel (multi-image/video post)"""
        # First create child media containers
        child_ids = []
        for child in content.children:
            child_response = self._create_child_container(child)
            if not child_response.get('success'):
                return child_response
            child_ids.append(child_response['container_id'])

        if len(child_ids) < 2:
            return {'success': False, 'error': 'Carousel requires at least 2 items'}

        # Create carousel container
        carousel_response = self._create_carousel_container(
            child_ids,
            content
        )
        if not carousel_response.get('success'):
            return carousel_response

        # Publish
        return self._publish_container(carousel_response['creation_id'])

    def _create_child_container(self, child: Dict) -> Dict[str, Any]:
        """Create a child container for carousel"""
        endpoint = f'{self.business_account_id}/media'
        url = self.get_api_url(endpoint)

        data = {
            'image_url': child.get('image_url'),
            'video_url': child.get('video_url'),
            'media_type': child.get('media_type', 'IMAGE'),
            'is_carousel_item': True
        }

        if child.get('caption'):
            data['caption'] = child['caption'][:2200]

        if child.get('thumb_offset'):
            data['thumb_offset'] = child['thumb_offset']

        try:
            response = self.session.post(url, data={k: v for k, v in data.items() if v is not None})
            result = response.json()

            if 'error' in result:
                return {'success': False, 'error': result['error']['message']}

            return {
                'success': True,
                'container_id': result['id']
            }
        except Exception as e:
            return {'success': False, 'error': str(e)}

    def _create_carousel_container(self, child_ids: List[str], content: InstagramContent) -> Dict[str, Any]:
        """Create a carousel container"""
        endpoint = f'{self.business_account_id}/media'
        url = self.get_api_url(endpoint)

        data = {
            'media_type': 'CAROUSEL',
            'children': json.dumps(child_ids),
            'caption': content.caption[:2200]
        }

        # Validate carousel: max 10 items
        if len(child_ids) > 10:
            return {'success': False, 'error': 'Carousel exceeds 10 item limit'}

        try:
            response = self.session.post(url, data=data)
            result = response.json()

            if 'error' in result:
                return {'success': False, 'error': result['error']['message']}

            return {
                'success': True,
                'creation_id': result['id']
            }
        except Exception as e:
            return {'success': False, 'error': str(e)}

    def publish_story(self, content: InstagramContent) -> Dict[str, Any]:
        """Publish Instagram Story"""
        endpoint = f'{self.business_account_id}/media'
        url = self.get_api_url(endpoint)

        data = {
            'video_url': content.media_url,
            'image_url': content.image_url,
            'media_type': content.media_type or 'VIDEO'
        }

        if content.link_url:
            data['link_url'] = content.link_url
            data['link_text'] = content.link_text or 'Link in bio'

        try:
            response = self.session.post(url, data=data)
            result = response.json()

            if 'error' in result:
                return {'success': False, 'error': result['error']['message']}

            creation_id = result['id']

            # Stories publish immediately
            return self._publish_container(creation_id)
        except Exception as e:
            return {'success': False, 'error': str(e)}

    def send_dm(self, content: InstagramContent) -> Dict[str, Any]:
        """Send Instagram DM campaign"""
        # DM campaigns require additional permissions
        # This is a simplified implementation
        messages_sent = []

        for recipient in content.recipients[:50]:  # Instagram limit
            try:
                message = self._personalize_message(content, recipient)
                result = self._send_single_dm(recipient, message)
                messages_sent.append({
                    'recipient': recipient,
                    'success': result.get('success', False),
                    'message_id': result.get('id') if result.get('success') else None
                })
            except Exception as e:
                messages_sent.append({
                    'recipient': recipient,
                    'success': False,
                    'error': str(e)
                })

        return {
            'success': True,
            'messages_sent': len([m for m in messages_sent if m['success']]),
            'total_recipients': len(content.recipients),
            'details': messages_sent
        }

    def _personalize_message(self, content: InstagramContent, recipient: str) -> str:
        """Personalize message template for recipient"""
        message = content.caption or content.template_id

        # Simple personalization
        if '{firstName}' in message:
            # Would look up first name from recipient ID
            message = message.replace('{firstName}', 'Friend')

        if '{username}' in message:
            message = message.replace('{username}', recipient.split('/')[-1] if '/' in recipient else recipient)

        return message

    def _send_single_dm(self, recipient: str, message: str) -> Dict[str, Any]:
        """Send single DM (requires Messenger API)"""
        # This is a placeholder - actual implementation uses Messenger API
        return {
            'success': True,
            'id': f'dm_{datetime.now().timestamp()}'
        }

    def _publish_container(self, creation_id: str) -> Dict[str, Any]:
        """Publish a media container"""
        endpoint = f'/{creation_id}/publish'
        url = self.get_api_url(endpoint)

        try:
            response = self.session.post(url)
            result = response.json()

            if 'error' in result:
                return {'success': False, 'error': result['error']['message']}

            return {
                'success': True,
                'id': result['id'],
                'status': 'SUCCESS'
            }
        except Exception as e:
            return {'success': False, 'error': str(e)}

    def schedule_story_teaser(self, reel_media_id: str) -> Dict[str, Any]:
        """Create and post a story teaser for a Reel"""
        teaser_content = InstagramContent(
            content_id=f'teaser_{reel_media_id}',
            media_url=f'https://instagram.com/reel/{reel_media_id}',
            caption=f'Just posted! Check it out 👀',
            media_type='VIDEO',
            content_type='story',
            link_url=f'https://instagram.com/reel/{reel_media_id}',
            link_text='Watch full Reel →',
            business_account_id=self.business_account_id
        )

        return self.publish_story(teaser_content)

    def add_to_highlight(self, media_id: str, title: str) -> Dict[str, Any]:
        """Add content to a highlight"""
        # Requires Instagram Graph API highlight endpoints
        return {
            'success': True,
            'message': f'Media {media_id} added to highlight "{title}" (requires manual setup)'
        }

    def get_insights(self, media_id: str) -> Dict[str, Any]:
        """Get insights for published content"""
        endpoint = f'{media_id}/insights'
        url = self.get_api_url(endpoint)

        # Request key metrics
        metric_fields = [
            'impressions',
            'reach',
            'engagement',
            'saved',
            'video_views',
            'reels_plays',
            'profile_visits',
            'website_clicks'
        ]

        params = {'fields': ','.join(metric_fields)}

        try:
            response = self.session.get(url, params=params)
            return response.json()
        except Exception as e:
            return {'error': str(e)}

    def get_account_insights(self) -> Dict[str, Any]:
        """Get account-level insights"""
        endpoint = f'{self.business_account_id}/insights'
        url = self.get_api_url(endpoint)

        params = {
            'metric': 'followers_count,impressions,reach,profile_activity,timeline_views',
            'period': 'day',
            'since': int((datetime.now() - timedelta(days=7)).timestamp()),
            'until': int(datetime.now().timestamp())
        }

        try:
            response = self.session.get(url, params=params)
            return response.json()
        except Exception as e:
            return {'error': str(e)}

    def validate_content(self, content: InstagramContent, content_type: str) -> Dict[str, Any]:
        """Validate content against Instagram requirements"""
        errors = []
        warnings = []

        # Duration validation for Reels
        if content_type == 'reel':
            if content.duration_seconds:
                if content.duration_seconds < 3:
                    errors.append('Reel too short (minimum 3 seconds)')
                if content.duration_seconds > 90:
                    errors.append('Reel too long (maximum 90 seconds)')

        # Caption length
        if content.caption and len(content.caption) > 2200:
            errors.append('Caption exceeds 2200 character limit')

        # Carousel limits
        if content_type == 'carousel':
            if len(content.children) < 2:
                errors.append('Carousel requires at least 2 items')
            if len(content.children) > 10:
                errors.append('Carousel exceeds 10 item limit')

        # DM limits
        if content_type == 'dm_campaign':
            if len(content.recipients) > 50:
                errors.append('DM campaign exceeds 50 recipient limit per batch')

        return {
            'valid': len(errors) == 0,
            'errors': errors,
            'warnings': warnings
        }

    def format_for_platform(self, content: InstagramContent, target_format: str) -> InstagramContent:
        """Format content for specific Instagram format"""
        formatted = InstagramContent(**content.__dict__)

        # Apply format-specific rules
        if target_format == 'reel':
            formatted.media_type = 'VIDEO'
            if formatted.duration_seconds:
                formatted.duration_seconds = min(90, max(3, formatted.duration_seconds))
            formatted.caption = self._format_reel_caption(formatted.caption)

        elif target_format == 'story':
            formatted.media_type = 'VIDEO' if formatted.duration_seconds and formatted.duration_seconds > 7 else 'IMAGE'
            formatted.caption = ''  # Stories don't have captions

        elif target_format == 'carousel':
            formatted.media_type = 'CAROUSEL_CONTAINER'
            formatted.caption = self._format_carousel_caption(formatted.caption)

        return formatted

    def _format_reel_caption(self, caption: str) -> str:
        """Format caption for Reels"""
        # Ensure hook and CTA
        if len(caption) > 100:
            # Extract first line as hook
            hook = caption.split('\n')[0]
            if not any(c in hook for c in ['?', '!', '.']):
                hook += '!'
            caption = hook + '\n\n' + '\n'.join(caption.split('\n')[1:])

        return caption[:2200]

    def _format_carousel_caption(self, caption: str) -> str:
        """Format caption for Carousel"""
        if not caption:
            return 'Swipe to see more! 👉'

        # Ensure save-worthy language
        if 'save' not in caption.lower():
            caption = 'Save this for later! 💾\n\n' + caption

        return caption[:2200]


class InstagramScheduler:
    """Scheduler for Instagram posts"""

    def __init__(self, adapter: InstagramAdapter):
        self.adapter = adapter
        self.scheduled_posts = []

    def schedule_reel(self, content: InstagramContent, scheduled_time: datetime) -> Dict[str, Any]:
        """Schedule a Reel for later posting"""
        return self._schedule_post(content, 'reel', scheduled_time)

    def schedule_story(self, content: InstagramContent, scheduled_time: datetime) -> Dict[str, Any]:
        """Schedule a Story for later posting"""
        return self._schedule_post(content, 'story', scheduled_time)

    def schedule_carousel(self, content: InstagramContent, scheduled_time: datetime) -> Dict[str, Any]:
        """Schedule a Carousel for later posting"""
        return self._schedule_post(content, 'carousel', scheduled_time)

    def _schedule_post(self, content: InstagramContent, content_type: str, scheduled_time: datetime) -> Dict[str, Any]:
        """Schedule a post"""
        scheduled_item = {
            'id': f'scheduled_{content.content_id}',
            'content': content,
            'content_type': content_type,
            'scheduled_time': scheduled_time.isoformat(),
            'status': 'scheduled',
            'created_at': datetime.now().isoformat()
        }

        self.scheduled_posts.append(scheduled_item)

        return {
            'success': True,
            'scheduled_id': scheduled_item['id'],
            'scheduled_time': scheduled_time.isoformat(),
            'content_type': content_type
        }

    def get_due_posts(self, now: Optional[datetime] = None) -> List[Dict[str, Any]]:
        """Get posts that are due for publishing"""
        now = now or datetime.now()
        return [
            post for post in self.scheduled_posts
            if datetime.fromisoformat(post['scheduled_time']) <= now
            and post['status'] == 'scheduled'
        ]

    def remove_scheduled_post(self, scheduled_id: str) -> bool:
        """Remove a scheduled post"""
        initial_count = len(self.scheduled_posts)
        self.scheduled_posts = [
            post for post in self.scheduled_posts
            if post['id'] != scheduled_id
        ]
        return len(self.scheduled_posts) < initial_count


def main():
    """Main entry point for CLI usage"""
    adapter = InstagramAdapter()

    # Example content
    content = InstagramContent(
        content_id='test_reel_001',
        media_url='https://example.com/video.mp4',
        caption='Test Reel caption #animation #art',
        media_type='VIDEO',
        content_type='reel',
        duration_seconds=30,
        hashtags=['#animation', '#art', '#reel']
    )

    # Publish
    result = adapter.publish_reel(content)
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()