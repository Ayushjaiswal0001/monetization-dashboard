"""
Cross-Platform Content Repurposing Module for Agent-Reach
Transforms content for YouTube, Instagram, Bilibili, and other platforms
"""

import os
import json
from typing import Dict, List, Optional, Any, Tuple
from dataclasses import dataclass, field
from datetime import datetime, timedelta
import subprocess
import tempfile


@dataclass
class ContentItem:
    """Represents a content item to be distributed"""
    id: str
    media_url: str
    caption: str
    format: str  # 16:9, 9:16, 1:1
    duration: Optional[int] = None
    hashtags: List[str] = field(default_factory=list)
    topics: List[str] = field(default_factory=list)
    quality_score: float = 0.0
    metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class TransformedContent:
    """Result of content transformation"""
    id: str
    source_id: str
    target_platform: str
    original_format: str
    transformed_format: str
    status: str
    transformations: List[Dict[str, Any]] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)
    media_url: str = ""
    caption: str = ""
    metadata: Dict[str, Any] = field(default_factory=dict)


class CrossPlatformTransformer:
    """Transforms content for different platforms"""

    PLATFORM_CONFIGS = {
        'youtube': {
            'format': 'horizontal',
            'aspect_ratio': '16:9',
            'duration': {'min': 15, 'max': 60},
            'caption_style': 'detailed_description',
            'thumbnail_style': 'bold_text_16:9'
        },
        'instagram_reels': {
            'format': 'vertical',
            'aspect_ratio': '9:16',
            'duration': {'min': 15, 'max': 90},
            'caption_style': 'short_hook_value_cta',
            'thumbnail_style': 'cover_frame_with_text_safe'
        },
        'instagram_carousel': {
            'format': 'square',
            'aspect_ratio': '1:1',
            'duration': 'static_slides',
            'caption_style': 'educational_worthy_save',
            'thumbnail_style': 'cover_slide'
        },
        'instagram_stories': {
            'format': 'vertical',
            'aspect_ratio': '9:16',
            'duration': {'min': 1, 'max': 60},
            'caption_style': 'minimal_overlay_text',
            'thumbnail_style': 'full_frame'
        },
        'bilibili': {
            'format': 'vertical',
            'aspect_ratio': '9:16',
            'duration': {'min': 15, 'max': 600},
            'caption_style': 'chinese_friendly_detailed',
            'thumbnail_style': 'anime_style_central'
        },
        'tiktok': {
            'format': 'vertical',
            'aspect_ratio': '9:16',
            'duration': {'min': 15, 'max': 600},
            'caption_style': 'trendy_brief_engaging',
            'thumbnail_style': 'high_contrast_first_frame'
        }
    }

    def __init__(self, config: Optional[Dict] = None):
        self.config = config or {}
        self.transformation_cache: Dict[str, TransformedContent] = {}

    def transform(self, content: ContentItem, target_platform: str,
                  options: Optional[Dict] = None) -> TransformedContent:
        """Transform content for a specific platform"""
        cache_key = f"{content.id}_{target_platform}"

        if cache_key in self.transformation_cache and not (options and options.get('force_refresh')):
            return self.transformation_cache[cache_key]

        platform_config = self.PLATFORM_CONFIGS.get(target_platform)
        if not platform_config:
            raise ValueError(f"Unknown target platform: {target_platform}")

        options = options or {}
        transformed = self._perform_transformation(content, target_platform, platform_config, options)
        self.transformation_cache[cache_key] = transformed

        return transformed

    def _perform_transformation(self, content: ContentItem, target_platform: str,
                                 config: Dict, options: Dict) -> TransformedContent:
        """Perform the actual transformation"""
        transformations = []

        # Format adaptation
        if content.format != config['aspect_ratio']:
            transform_result = self._adapt_format(content, content.format,
                                                   config['aspect_ratio'], target_platform)
            content = self._update_content_format(content, transform_result)
            transformations.append(transform_result)

        # Caption adaptation
        caption_result = self._adapt_caption(content.caption, target_platform, content)

        return TransformedContent(
            id=f"{content.id}_{target_platform}",
            source_id=content.id,
            target_platform=target_platform,
            original_format=content.format,
            transformed_format=config['aspect_ratio'],
            status='ready_for_publish',
            transformations=transformations,
            media_url=content.media_url,  # In real implementation, would be transformed URL
            caption=caption_result['text'],
            metadata=self._generate_platform_metadata(content, target_platform, config)
        )

    def _adapt_format(self, content: ContentItem, source_format: str,
                       target_format: str, platform: str) -> Dict[str, Any]:
        """Adapt media format for different platforms"""
        if source_format == '16:9' and target_format == '9:16':
            return self._vertical_crop(content)
        elif source_format == '9:16' and target_format == '16:9':
            return self._horizontal_expand(content)
        elif target_format == '1:1':
            return self._square_crop(content)
        else:
            return {'type': 'format_no_change', 'steps': ['no_transformation_needed']}

    def _vertical_crop(self, content: ContentItem) -> Dict[str, Any]:
        """Smart vertical crop for 16:9 to 9:16"""
        return {
            'type': 'format_adaptation',
            'steps': [
                'detect_main_subject',
                'calculate_safe_crop_area',
                'apply_vertical_crop',
                'resize_to_1080x1920',
                'generate_cover_frame'
            ],
            'output_url': f"{content.media_url}?format=vertical&resolution=1080x1920"
        }

    def _horizontal_expand(self, content: ContentItem) -> Dict[str, Any]:
        """Horizontal expand for 9:16 to 16:9"""
        return {
            'type': 'format_adaptation',
            'steps': [
                'calculate_pan_scan_bounds',
                'add_pillarbox_padding',
                'resize_to_1920x1080'
            ],
            'output_url': f"{content.media_url}?format=horizontal&resolution=1920x1080"
        }

    def _square_crop(self, content: ContentItem) -> Dict[str, Any]:
        """Square crop for carousel format"""
        return {
            'type': 'format_adaptation',
            'steps': [
                'center_crop_to_square',
                'resize_to_1080x1080',
                'create_slides_from_animation'
            ],
            'output_url': f"{content.media_url}?format=square&resolution=1080x1080"
        }

    def _update_content_format(self, content: ContentItem, transform: Dict) -> ContentItem:
        """Update content with transformation result"""
        new_content = ContentItem(**content.__dict__)
        new_content.format = '9:16' if 'vertical' in str(transform) else new_content.format
        new_content.media_url = transform.get('output_url', content.media_url)
        return new_content

    def _adapt_caption(self, caption: str, platform: str, content: ContentItem) -> Dict[str, Any]:
        """Adapt caption for platform"""
        caption_length_limits = {
            'youtube': 10000,
            'instagram_reels': 2200,
            'instagram_stories': 0,  # No caption
            'instagram_carousel': 2200,
            'bilibili': 30000,
            'tiktok': 150
        }

        max_length = caption_length_limits.get(platform, 2200)
        adapted = caption

        if len(adapted) > max_length:
            adapted = adapted[:max_length]

        # Platform-specific formatting
        if platform == 'instagram_reels':
            adapted = self._make_hook_and_cta(adapted)
        elif platform == 'tiktok':
            adapted = self._make_trendy(adapted)
        elif platform == 'youtube':
            adapted = self._make_detailed(adapted, content)
        elif platform == 'instagram_carousel':
            adapted = self._make_educational(adapted)

        return {'text': adapted, 'analysis': {'adapted_for': platform}}

    def _make_hook_and_cta(self, caption: str) -> str:
        """Format as short hook + CTA for Instagram Reels"""
        lines = caption.split('\n')
        if len(lines) > 1:
            return f"{lines[0]}\n\n{lines[-1]}"
        elif len(caption) > 100:
            return f"{caption[:100]}...\n\nFollow for more!"
        return caption

    def _make_trendy(self, caption: str) -> str:
        """Make caption trendy for TikTok"""
        if len(caption) <= 100:
            return caption
        return f"{caption[:100]}\n\n#fyp #viral #trending"

    def _make_detailed(self, caption: str, content: ContentItem) -> str:
        """Enhance with timestamps for YouTube"""
        if hasattr(content, 'timestamps') and content.timestamps:
            ts_section = "\n\nTimestamps:\n"
            for ts in content.timestamps:
                ts_section += f"{ts.get('start', '0:00')}-{ts.get('end', '0:00')}: {ts.get('text', '')}\n"
            return caption + ts_section
        return caption

    def _make_educational(self, caption: str) -> str:
        """Make caption educational for Carousel"""
        if 'save' not in caption.lower():
            return f"💾 Save this for later!\n\n{caption}"
        return caption

    def _generate_platform_metadata(self, content: ContentItem,
                                     platform: str, config: Dict) -> Dict[str, Any]:
        """Generate platform-specific metadata"""
        return {
            'platform': platform,
            'contentType': self._determine_content_type(content, platform),
            'timing': self._calculate_optimal_timing(platform),
            'tags': self._generate_platform_tags(content, platform),
            'visibility': self._determine_visibility(content),
            'engagementFeatures': self._determine_engagement_features(platform)
        }

    def _determine_content_type(self, content: ContentItem, platform: str) -> str:
        """Determine content type for platform"""
        if 'tutorial' in content.topics:
            return 'tutorial'
        if 'process' in content.topics:
            return 'process'
        if 'short' in content.topics:
            return 'shorts'
        return 'general'

    def _calculate_optimal_timing(self, platform: str) -> datetime:
        """Calculate optimal posting time"""
        default_times = {
            'youtube': ['12:00', '15:00', '17:00', '19:00'],
            'instagram_reels': ['11:00', '14:00', '17:00', '19:00', '21:00'],
            'instagram_stories': ['09:00', '12:00', '15:00', '18:00', '21:00'],
            'instagram_carousel': ['10:00', '14:00', '18:00'],
            'bilibili': ['19:00', '20:00', '21:00'],
            'tiktok': ['18:00', '20:00', '22:00']
        }

        times = default_times.get(platform, ['12:00'])
        return self._parse_time(times[0])

    def _parse_time(self, time_str: str) -> datetime:
        """Parse time string to datetime"""
        now = datetime.now()
        hours, minutes = map(int, time_str.split(':'))
        return now.replace(hour=hours, minute=minutes, second=0, microsecond=0)

    def _generate_platform_tags(self, content: ContentItem, platform: str) -> List[str]:
        """Generate platform-specific tags"""
        base_tags = ['content', 'video']
        tags = base_tags + content.hashtags[:10]
        return list(set(tags))

    def _determine_visibility(self, content: ContentItem) -> str:
        """Determine content visibility"""
        return content.metadata.get('visibility', 'public')

    def _determine_engagement_features(self, platform: str) -> List[str]:
        """Get platform-specific engagement features"""
        features = {
            'youtube': ['like', 'comment', 'share', 'subscribe', 'notification'],
            'instagram_reels': ['like', 'comment', 'share', 'save', 'follow'],
            'instagram_stories': ['like', 'comment', 'reply', 'sticker', 'share'],
            'instagram_carousel': ['like', 'comment', 'save', 'share', 'follow'],
            'bilibili': ['like', 'comment', 'coin', 'share', 'follow'],
            'tiktok': ['like', 'comment', 'share', 'duet', 'stitch', 'follow']
        }
        return features.get(platform, ['like', 'comment', 'share'])

    def transform_batch(self, content: ContentItem, target_platforms: List[str],
                        options: Optional[Dict] = None) -> Dict[str, Any]:
        """Transform content for multiple platforms"""
        results = {}
        errors = []

        for platform in target_platforms:
            try:
                results[platform] = self.transform(content, platform, options)
            except Exception as e:
                errors.append({'platform': platform, 'error': str(e)})
                results[platform] = {'status': 'error', 'error': str(e)}

        success_count = sum(1 for r in results.values() if getattr(r, 'status', '') != 'error')

        return {
            'sourceId': content.id,
            'platforms': results,
            'successCount': success_count,
            'totalCount': len(target_platforms),
            'completionRate': success_count / len(target_platforms) if target_platforms else 0,
            'errors': errors
        }


def main():
    """CLI entry point"""
    import argparse
    parser = argparse.ArgumentParser(description='Cross-platform content transformer')
    parser.add_argument('content_id', help='Content ID to transform')
    parser.add_argument('--target', choices=['youtube', 'instagram_reels', 'instagram_stories',
                                              'instagram_carousel', 'bilibili', 'tiktok'],
                        required=True, help='Target platform')

    args = parser.parse_args()

    transformer = CrossPlatformTransformer()
    content = ContentItem(id=args.content_id, media_url='', caption='Test caption', format='16:9')
    result = transformer.transform(content, args.target)

    print(f"Transformed content for {args.target}:")
    print(f"  Status: {result.status}")
    print(f"  Output: {result.media_url}")


if __name__ == '__main__':
    main()