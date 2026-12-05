/**
 * instagram-data.js
 * Centralized static configuration & Reels-style layered carousel engine
 * for Redesign Dental Clinics Instagram showcase.
 *
 * Integrating the 6 ordered Instagram URLs:
 *   1. https://www.instagram.com/reel/DgKXWDbRPxm/
 *   2. https://www.instagram.com/p/DeL4Wr0RKqD/
 *   3. https://www.instagram.com/reel/DfzvpTRReMw/
 *   4. https://www.instagram.com/reel/DemELf5RCMr/
 *   5. https://www.instagram.com/reel/Cjw9kudJjnd/
 *   6. https://www.instagram.com/reel/DcEjQr-zEvz/
 *
 * Authorized MP4 workflow (no scraping / unapproved Instagram APIs):
 *   Place the clinic's exported .mp4 files in assets/video/instagram/ matching
 *   each entry's `expectedVideo` path and set `video: expectedVideo` (or drop
 *   the files and assign `video`) to activate native muted HTML5 Reel autoplay.
 */
const instagramPosts = [
  {
    id: "instagram-01",
    shortcode: "DgKXWDbRPxm",
    mediaKind: "reel",
    type: "reel",
    image: "assets/img/instagram/reel-01-DgKXWDbRPxm.webp",
    poster: "assets/img/instagram/reel-01-DgKXWDbRPxm.webp",
    video: "assets/video/instagram/reel-01-DgKXWDbRPxm.mp4",
    width: 720,
    height: 1280,
    alt: "Redesign Dental Clinics Instagram Reel DgKXWDbRPxm - Patient smile transformation",
    url: "https://www.instagram.com/reel/DgKXWDbRPxm/"
  },
  {
    id: "instagram-02",
    shortcode: "DeL4Wr0RKqD",
    mediaKind: "post",
    type: "post",
    image: "assets/img/instagram/post-02-DeL4Wr0RKqD.webp",
    poster: "assets/img/instagram/post-02-DeL4Wr0RKqD.webp",
    video: "assets/video/instagram/post-02-DeL4Wr0RKqD.mp4",
    width: 720,
    height: 1280,
    alt: "Redesign Dental Clinics Instagram post DeL4Wr0RKqD - Clinical excellence and care",
    url: "https://www.instagram.com/p/DeL4Wr0RKqD/"
  },
  {
    id: "instagram-03",
    shortcode: "DfzvpTRReMw",
    mediaKind: "reel",
    type: "reel",
    image: "assets/img/instagram/reel-03-DfzvpTRReMw.webp",
    poster: "assets/img/instagram/reel-03-DfzvpTRReMw.webp",
    video: "assets/video/instagram/reel-03-DfzvpTRReMw.mp4",
    width: 720,
    height: 1280,
    alt: "Redesign Dental Clinics Instagram Reel DfzvpTRReMw - Modern facility in Banjara Hills",
    url: "https://www.instagram.com/reel/DfzvpTRReMw/"
  },
  {
    id: "instagram-04",
    shortcode: "DemELf5RCMr",
    mediaKind: "reel",
    type: "reel",
    image: "assets/img/instagram/reel-04-DemELf5RCMr.webp",
    poster: "assets/img/instagram/reel-04-DemELf5RCMr.webp",
    video: "assets/video/instagram/reel-04-DemELf5RCMr.mp4",
    width: 720,
    height: 1280,
    alt: "Redesign Dental Clinics Instagram Reel DemELf5RCMr - Precision dental treatment",
    url: "https://www.instagram.com/reel/DemELf5RCMr/"
  },
  {
    id: "instagram-05",
    shortcode: "Cjw9kudJjnd",
    mediaKind: "reel",
    type: "reel",
    image: "assets/img/instagram/reel-05-Cjw9kudJjnd.webp",
    poster: "assets/img/instagram/reel-05-Cjw9kudJjnd.webp",
    video: "assets/video/instagram/reel-05-Cjw9kudJjnd.mp4",
    width: 720,
    height: 1280,
    alt: "Redesign Dental Clinics Instagram Reel Cjw9kudJjnd - Specialist dental consultation",
    url: "https://www.instagram.com/reel/Cjw9kudJjnd/"
  },
  {
    id: "instagram-06",
    shortcode: "DcEjQr-zEvz",
    mediaKind: "reel",
    type: "reel",
    image: "assets/img/instagram/reel-06-DcEjQr-zEvz.webp",
    poster: "assets/img/instagram/reel-06-DcEjQr-zEvz.webp",
    video: "assets/video/instagram/reel-06-DcEjQr-zEvz.mp4",
    width: 720,
    height: 1280,
    alt: "Redesign Dental Clinics Instagram Reel DcEjQr-zEvz - Restoring healthy confident smiles",
    url: "https://www.instagram.com/reel/DcEjQr-zEvz/"
  }
];

if (typeof window !== 'undefined') {
  window.instagramPosts = instagramPosts;

  (function () {
    'use strict';

    var AUTOPLAY_INTERVAL = 5200;
    var ANIMATION_DURATION = 460;

    function escapeAttr(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    function createInstagramIconSvg(size) {
      var dim = size || 26;
      return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="' + dim + '" height="' + dim + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>' +
          '<path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>' +
          '<line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>' +
        '</svg>'
      );
    }

    function createMutedIconSvg() {
      return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>' +
          '<line x1="23" y1="9" x2="17" y2="15"></line>' +
          '<line x1="17" y1="9" x2="23" y2="15"></line>' +
        '</svg>'
      );
    }

    function createUnmutedIconSvg() {
      return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>' +
          '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>' +
          '<path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>' +
        '</svg>'
      );
    }

    function createPlayIconSvg() {
      return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
          '<polygon points="6 4 20 12 6 20 6 4"></polygon>' +
        '</svg>'
      );
    }

    function createPauseIconSvg() {
      return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
          '<rect x="6" y="4" width="4" height="16" rx="1"></rect>' +
          '<rect x="14" y="4" width="4" height="16" rx="1"></rect>' +
        '</svg>'
      );
    }

    function createExternalArrowSvg() {
      return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M7 17L17 7"></path>' +
          '<path d="M8 7h9v9"></path>' +
        '</svg>'
      );
    }

    function buildCardHtml(post, ringIndex, loadEager) {
      var hasVideo = Boolean(post.video);
      var safeAlt = escapeAttr(post.alt);
      var safeUrl = escapeAttr(post.url || 'https://www.instagram.com/redesign.dental.clinics/');
      var imgSrc = escapeAttr(post.poster || post.image);
      var wAttr = post.width ? ' width="' + post.width + '"' : '';
      var hAttr = post.height ? ' height="' + post.height + '"' : '';

      var posterMarkup = imgSrc
        ? '<img ' +
            (loadEager ? 'src="' + imgSrc + '" loading="eager"' : 'data-src="' + imgSrc + '" loading="lazy"') +
            ' alt="' + safeAlt + '" class="instagram-post_img"' + wAttr + hAttr + ' decoding="async" draggable="false" />'
        : '';

      var videoMarkup = '';
      var controlsMarkup = '';
      if (hasVideo) {
        var posterAttr = imgSrc ? ' poster="' + imgSrc + '"' : '';
        videoMarkup =
          '<video class="instagram-post_video" playsinline muted loop preload="none"' + posterAttr +
          ' data-src="' + escapeAttr(post.video) + '" aria-label="' + safeAlt + '"></video>';

        controlsMarkup =
          '<button type="button" class="instagram-reel_sound-btn" aria-label="Unmute reel audio" aria-pressed="false" title="Unmute">' +
            createMutedIconSvg() +
          '</button>' +
          '<button type="button" class="instagram-reel_play-badge" aria-label="Play reel" aria-pressed="false" title="Play / Pause">' +
            createPlayIconSvg() +
          '</button>';
      }

      var viewLinkMarkup =
        '<a href="' + safeUrl + '" target="_blank" rel="noopener noreferrer" class="instagram-reel_view-link" aria-label="View on Instagram: ' + safeAlt + '">' +
          createInstagramIconSvg(14) +
          '<span>View on Instagram</span>' +
          createExternalArrowSvg() +
        '</a>';

      return (
        '<div class="instagram-post_card' + (hasVideo ? ' has-reel-video' : '') + '" data-ring-index="' + ringIndex + '" data-post-url="' + safeUrl + '" role="group" aria-label="' + safeAlt + '" draggable="false">' +
          '<div class="instagram-post_media">' +
            posterMarkup +
            videoMarkup +
            '<div class="instagram-post_scrim" aria-hidden="true"></div>' +
            '<div class="instagram-post_overlay">' +
              '<div class="instagram-post_icon-wrap">' +
                createInstagramIconSvg(26) +
              '</div>' +
              '<span class="instagram-post_handle">@redesign.dental.clinics</span>' +
            '</div>' +
            controlsMarkup +
            viewLinkMarkup +
          '</div>' +
        '</div>'
      );
    }

    function initInstagramReelsCarousel() {
      var carousel = document.getElementById('instagram-reels-carousel');
      var stage = document.getElementById('instagram-reels-stage');
      var track = document.getElementById('instagram-posts-grid');
      if (!carousel || !stage || !track || !instagramPosts.length) return;

      if (carousel._reelsInitted) return;
      carousel._reelsInitted = true;

      var prevBtn = carousel.querySelector('.instagram-reels_nav-btn.is-prev');
      var nextBtn = carousel.querySelector('.instagram-reels_nav-btn.is-next');

      var reducedMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
      var prefersReducedMotion = Boolean(reducedMotionQuery && reducedMotionQuery.matches);

      // Repeat posts into a ring of >= 10 cards so the wrap point stays well off-stage
      var count = instagramPosts.length;
      var copies = Math.max(2, Math.ceil(10 / count));
      var ringPosts = [];
      for (var c = 0; c < copies; c++) {
        for (var i = 0; i < count; i++) {
          ringPosts.push(instagramPosts[i]);
        }
      }
      var ringLen = ringPosts.length;
      var halfRing = ringLen / 2;

      track.innerHTML = ringPosts.map(function (post, idx) {
        var d = idx > halfRing ? idx - ringLen : idx;
        var shouldEagerLoad = Math.abs(d) <= 2.5;
        return buildCardHtml(post, idx, shouldEagerLoad);
      }).join('');

      var cards = Array.from(track.querySelectorAll('.instagram-post_card'));

      // Attach video error handlers once so broken MP4s fall back cleanly to their poster image
      cards.forEach(function (card) {
        var video = card.querySelector('video.instagram-post_video');
        if (!video) return;

        video.addEventListener('error', function () {
          card.classList.add('is-video-error');
          card.classList.remove('is-video-playing', 'is-autoplay-blocked');
        });
      });

      var currentPos = 0;
      var targetPos = 0;
      var isAnimating = false;
      var animStartPos = 0;
      var animTargetPos = 0;
      var animStartTime = 0;
      var animRafId = null;

      var isHovered = false;
      var isFocused = false;
      var isUnmuted = false;
      var isInViewport = true;
      var autoplayTimer = null;

      // Drag / Touch state
      var isDragging = false;
      var dragMode = null; // 'touch' | 'mouse'
      var dragAxisLock = null; // 'x' | 'y' | null
      var dragStartX = 0;
      var dragStartY = 0;
      var dragLastX = 0;
      var dragStartPos = 0;
      var hasDragged = false;
      var suppressNextClick = false;

      // Cached responsive geometry
      var metrics = {
        stageWidth: 1140,
        cardWidth: 310,
        step1: 224,
        step2: 404,
        isSmallMobile: false
      };

      function measure() {
        var stageWidth = stage.clientWidth || window.innerWidth;
        var vw = window.innerWidth;
        var sampleCard = cards[0];
        var cardWidth = sampleCard ? sampleCard.offsetWidth : 300;
        if (!cardWidth || cardWidth < 80) {
          cardWidth = vw >= 1024 ? 310 : vw >= 768 ? 270 : Math.min(264, vw * 0.7);
        }

        var step1, step2;
        if (vw >= 1024) {
          step1 = Math.min(cardWidth * 0.72, Math.max(150, (stageWidth - cardWidth) * 0.34));
          step2 = Math.min(cardWidth * 1.29, Math.max(step1 + 90, (stageWidth - cardWidth * 0.68) * 0.49));
        } else if (vw >= 768) {
          step1 = Math.min(cardWidth * 0.68, Math.max(130, (stageWidth - cardWidth) * 0.36));
          step2 = Math.min(cardWidth * 1.18, Math.max(step1 + 70, (stageWidth - cardWidth * 0.66) * 0.49));
        } else {
          step1 = Math.min(cardWidth * 0.56, Math.max(96, stageWidth * 0.31));
          step2 = cardWidth * 0.96;
        }

        metrics.stageWidth = stageWidth;
        metrics.cardWidth = cardWidth;
        metrics.step1 = step1;
        metrics.step2 = step2;
        metrics.isSmallMobile = vw < 520;
      }

      function normalizePos(pos) {
        return ((pos % ringLen) + ringLen) % ringLen;
      }

      function signedDistance(ringIdx, pos) {
        var raw = ((ringIdx - pos) % ringLen + ringLen) % ringLen;
        return raw > halfRing ? raw - ringLen : raw;
      }

      function ensureMediaLoaded(card) {
        var img = card.querySelector('img[data-src]');
        if (img) {
          img.setAttribute('src', img.getAttribute('data-src'));
          img.removeAttribute('data-src');
        }
      }

      function updateSoundButtonUi(card, muted) {
        var soundBtn = card.querySelector('.instagram-reel_sound-btn');
        if (!soundBtn) return;
        soundBtn.innerHTML = muted ? createMutedIconSvg() : createUnmutedIconSvg();
        soundBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
        soundBtn.setAttribute('aria-label', muted ? 'Unmute reel audio' : 'Mute reel audio');
        soundBtn.setAttribute('title', muted ? 'Unmute' : 'Mute');
        soundBtn.classList.toggle('is-unmuted', !muted);
      }

      function updatePlayButtonUi(card, playing) {
        var playBtn = card.querySelector('.instagram-reel_play-badge');
        if (!playBtn) return;
        playBtn.innerHTML = playing ? createPauseIconSvg() : createPlayIconSvg();
        playBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
        playBtn.setAttribute('aria-label', playing ? 'Pause reel' : 'Play reel');
      }

      function syncVideos() {
        var activeHasUnmutedSound = false;

        cards.forEach(function (card) {
          var video = card.querySelector('video.instagram-post_video');
          if (!video) return;

          var isActive = card.classList.contains('is-active');
          var hasError = card.classList.contains('is-video-error');

          if (isActive && !hasError) {
            if (!video.getAttribute('src') && video.getAttribute('data-src')) {
              video.setAttribute('src', video.getAttribute('data-src'));
              video.load();
            }

            if (isInViewport && !document.hidden) {
              if (!isUnmuted) {
                video.muted = true;
              }
              updateSoundButtonUi(card, video.muted);
              if (!video.muted) activeHasUnmutedSound = true;

              var playPromise = video.play();
              if (playPromise && typeof playPromise.then === 'function') {
                playPromise.then(function () {
                  card.classList.add('is-video-playing');
                  card.classList.remove('is-autoplay-blocked');
                  updatePlayButtonUi(card, true);
                }).catch(function () {
                  card.classList.remove('is-video-playing');
                  card.classList.add('is-autoplay-blocked');
                  updatePlayButtonUi(card, false);
                });
              } else {
                card.classList.add('is-video-playing');
                updatePlayButtonUi(card, !video.paused);
              }
            } else {
              if (!video.paused) {
                try { video.pause(); } catch (e) {}
              }
              card.classList.remove('is-video-playing');
              updatePlayButtonUi(card, false);
            }
          } else {
            if (!video.paused) {
              try { video.pause(); } catch (e) {}
            }
            if (video.currentTime > 0) {
              try { video.currentTime = 0; } catch (e) {}
            }
            video.muted = true;
            updateSoundButtonUi(card, true);
            updatePlayButtonUi(card, false);
            card.classList.remove('is-video-playing', 'is-autoplay-blocked');
          }
        });

        isUnmuted = activeHasUnmutedSound;
      }

      function render() {
        var step1 = metrics.step1;
        var step2 = metrics.step2;
        var isSmallMobile = metrics.isSmallMobile;

        for (var i = 0; i < ringLen; i++) {
          var card = cards[i];
          var d = signedDistance(i, currentPos);
          var absD = Math.abs(d);
          var sign = d < 0 ? -1 : 1;

          var x, scale, opacity;
          if (absD <= 1) {
            x = absD * step1;
            scale = 1 - absD * 0.16;
            opacity = 1 - absD * 0.06;
          } else if (absD <= 2) {
            x = step1 + (absD - 1) * (step2 - step1);
            scale = 0.84 - (absD - 1) * 0.15;
            opacity = isSmallMobile
              ? Math.max(0, 0.94 - (absD - 1) * 0.94)
              : 0.94 - (absD - 1) * 0.18;
          } else if (absD <= 3) {
            x = step2 + (absD - 2) * (step2 - step1) * 0.65;
            scale = 0.69 - (absD - 2) * 0.11;
            opacity = isSmallMobile ? 0 : Math.max(0, 0.76 * (1 - (absD - 2) * 1.4));
          } else {
            x = step2 + (step2 - step1) * 0.65;
            scale = 0.58;
            opacity = 0;
          }

          var tx = sign * x;
          var zIndex = Math.max(1, Math.round(30 - absD * 9));
          var isVisible = opacity > 0.01 && absD <= 2.6;
          var isActive = absD < 0.35;

          if (absD <= 2.8) {
            ensureMediaLoaded(card);
          }

          card.style.transform = 'translate3d(calc(-50% + ' + tx.toFixed(2) + 'px), -50%, 0) scale(' + scale.toFixed(4) + ')';
          card.style.opacity = opacity.toFixed(3);
          card.style.zIndex = String(zIndex);
          card.style.pointerEvents = isVisible ? 'auto' : 'none';
          card.style.visibility = opacity > 0.005 ? 'visible' : 'hidden';

          card.classList.toggle('is-active', isActive);
          card.classList.toggle('is-side', !isActive && isVisible);
          card.setAttribute('aria-hidden', isActive || isVisible ? 'false' : 'true');
          card.tabIndex = isActive ? 0 : -1;
        }
      }

      function easeOutCubic(t) {
        return 1 - Math.pow(1 - t, 3);
      }

      function stopAnimation() {
        if (animRafId) {
          cancelAnimationFrame(animRafId);
          animRafId = null;
        }
        isAnimating = false;
      }

      function animateTo(newTarget) {
        stopAnimation();
        isUnmuted = false;
        targetPos = newTarget;

        // Pause any active video cleanly before transition begins
        cards.forEach(function (card) {
          var video = card.querySelector('video.instagram-post_video');
          if (video && !video.paused) {
            try { video.pause(); } catch (e) {}
            card.classList.remove('is-video-playing');
          }
        });

        if (prefersReducedMotion) {
          currentPos = normalizePos(targetPos);
          targetPos = currentPos;
          render();
          syncVideos();
          return;
        }

        animStartPos = currentPos;
        animTargetPos = targetPos;
        animStartTime = performance.now();
        isAnimating = true;

        function step(now) {
          if (!isAnimating) return;
          var elapsed = now - animStartTime;
          var progress = Math.min(1, elapsed / ANIMATION_DURATION);
          var eased = easeOutCubic(progress);

          currentPos = animStartPos + (animTargetPos - animStartPos) * eased;
          render();

          if (progress < 1) {
            animRafId = requestAnimationFrame(step);
          } else {
            isAnimating = false;
            animRafId = null;
            currentPos = normalizePos(animTargetPos);
            targetPos = currentPos;
            render();
            syncVideos();
          }
        }

        animRafId = requestAnimationFrame(step);
      }

      function goBy(delta) {
        var base = isAnimating ? targetPos : Math.round(currentPos);
        animateTo(base + delta);
      }

      function stopAutoplay() {
        if (autoplayTimer) {
          clearInterval(autoplayTimer);
          autoplayTimer = null;
        }
      }

      function startAutoplay() {
        stopAutoplay();
        if (prefersReducedMotion) return;
        autoplayTimer = setInterval(function () {
          if (!isHovered && !isFocused && !isDragging && !isUnmuted && isInViewport && !document.hidden) {
            goBy(1);
          }
        }, AUTOPLAY_INTERVAL);
      }

      function resetAutoplay() {
        startAutoplay();
      }

      // Navigation buttons
      if (prevBtn) {
        prevBtn.addEventListener('click', function (e) {
          e.preventDefault();
          goBy(-1);
          resetAutoplay();
        });
      }

      if (nextBtn) {
        nextBtn.addEventListener('click', function (e) {
          e.preventDefault();
          goBy(1);
          resetAutoplay();
        });
      }

      // Keyboard navigation when focused inside carousel
      carousel.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goBy(-1);
          resetAutoplay();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          goBy(1);
          resetAutoplay();
        } else if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('instagram-post_card')) {
          var postUrl = e.target.getAttribute('data-post-url');
          if (postUrl) {
            window.open(postUrl, '_blank', 'noopener,noreferrer');
          }
        }
      });

      // Hover & focus pause/resume
      carousel.addEventListener('mouseenter', function () {
        isHovered = true;
      });
      carousel.addEventListener('mouseleave', function () {
        isHovered = false;
      });
      carousel.addEventListener('focusin', function () {
        isFocused = true;
      });
      carousel.addEventListener('focusout', function (e) {
        if (!carousel.contains(e.relatedTarget)) {
          isFocused = false;
        }
      });

      // Card & control click handling
      track.addEventListener('click', function (e) {
        if (suppressNextClick) {
          suppressNextClick = false;
          e.preventDefault();
          e.stopPropagation();
          return;
        }

        // Direct click on "View on Instagram" link opens naturally
        if (e.target.closest('.instagram-reel_view-link')) {
          e.stopPropagation();
          return;
        }

        // Mute / Unmute button
        var soundBtn = e.target.closest('.instagram-reel_sound-btn');
        if (soundBtn) {
          e.preventDefault();
          e.stopPropagation();
          var cardForSound = soundBtn.closest('.instagram-post_card');
          var videoForSound = cardForSound ? cardForSound.querySelector('video.instagram-post_video') : null;
          if (videoForSound && !cardForSound.classList.contains('is-video-error')) {
            videoForSound.muted = !videoForSound.muted;
            isUnmuted = !videoForSound.muted;
            updateSoundButtonUi(cardForSound, videoForSound.muted);
            if (videoForSound.paused) {
              var playAudioPromise = videoForSound.play();
              if (playAudioPromise && typeof playAudioPromise.then === 'function') {
                playAudioPromise.then(function () {
                  cardForSound.classList.add('is-video-playing');
                  cardForSound.classList.remove('is-autoplay-blocked');
                  updatePlayButtonUi(cardForSound, true);
                }).catch(function () {});
              }
            }
          }
          return;
        }

        // Play / Pause button
        var playBtn = e.target.closest('.instagram-reel_play-badge');
        if (playBtn) {
          e.preventDefault();
          e.stopPropagation();
          var cardForBtn = playBtn.closest('.instagram-post_card');
          var video = cardForBtn ? cardForBtn.querySelector('video.instagram-post_video') : null;
          if (video && !cardForBtn.classList.contains('is-video-error')) {
            if (video.paused) {
              var p = video.play();
              if (p && typeof p.then === 'function') {
                p.then(function () {
                  cardForBtn.classList.add('is-video-playing');
                  cardForBtn.classList.remove('is-autoplay-blocked');
                  updatePlayButtonUi(cardForBtn, true);
                }).catch(function () {});
              }
            } else {
              video.pause();
              cardForBtn.classList.remove('is-video-playing');
              updatePlayButtonUi(cardForBtn, false);
            }
          }
          return;
        }

        var card = e.target.closest('.instagram-post_card');
        if (!card) return;

        if (!card.classList.contains('is-active')) {
          e.preventDefault();
          var ringIdx = parseInt(card.getAttribute('data-ring-index'), 10);
          if (!isNaN(ringIdx)) {
            var d = signedDistance(ringIdx, currentPos);
            animateTo(currentPos + d);
            resetAutoplay();
          }
          return;
        }

        // Active card click: open original Instagram URL in new tab
        var activeUrl = card.getAttribute('data-post-url');
        if (activeUrl) {
          window.open(activeUrl, '_blank', 'noopener,noreferrer');
        }
      });

      // Touch swipe (axis-locked so vertical page scrolling is never blocked)
      stage.addEventListener('touchstart', function (e) {
        if (e.touches.length !== 1) return;
        stopAnimation();
        isDragging = true;
        dragMode = 'touch';
        dragAxisLock = null;
        dragStartX = e.touches[0].clientX;
        dragStartY = e.touches[0].clientY;
        dragLastX = dragStartX;
        dragStartPos = currentPos;
        hasDragged = false;
      }, { passive: true });

      stage.addEventListener('touchmove', function (e) {
        if (!isDragging || dragMode !== 'touch' || e.touches.length !== 1) return;
        var x = e.touches[0].clientX;
        var y = e.touches[0].clientY;
        var dx = x - dragStartX;
        var dy = y - dragStartY;

        if (dragAxisLock === null) {
          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
          if (Math.abs(dy) >= Math.abs(dx)) {
            dragAxisLock = 'y';
            isDragging = false;
            dragMode = null;
            return;
          }
          dragAxisLock = 'x';
        }

        if (dragAxisLock === 'x') {
          e.preventDefault();
          dragLastX = x;
          if (Math.abs(dx) > 8) hasDragged = true;
          currentPos = dragStartPos - dx / Math.max(130, metrics.step1);
          render();
        }
      }, { passive: false });

      function endTouchDrag() {
        if (dragMode !== 'touch') return;
        var wasHorizontal = dragAxisLock === 'x';
        var dx = dragLastX - dragStartX;
        isDragging = false;
        dragMode = null;
        dragAxisLock = null;

        if (wasHorizontal) {
          if (hasDragged) suppressNextClick = true;
          var snapTarget = Math.round(currentPos);
          if (Math.abs(dx) > 38 && snapTarget === Math.round(dragStartPos)) {
            snapTarget = Math.round(dragStartPos) + (dx < 0 ? 1 : -1);
          }
          animateTo(snapTarget);
          resetAutoplay();
          setTimeout(function () { suppressNextClick = false; }, 120);
        }
      }

      stage.addEventListener('touchend', endTouchDrag, { passive: true });
      stage.addEventListener('touchcancel', endTouchDrag, { passive: true });

      // Desktop mouse drag support
      stage.addEventListener('mousedown', function (e) {
        if (e.button !== 0) return;
        if (e.target.closest('button, a')) return;
        stopAnimation();
        isDragging = true;
        dragMode = 'mouse';
        dragStartX = e.clientX;
        dragLastX = e.clientX;
        dragStartPos = currentPos;
        hasDragged = false;
      });

      window.addEventListener('mousemove', function (e) {
        if (!isDragging || dragMode !== 'mouse') return;
        var dx = e.clientX - dragStartX;
        dragLastX = e.clientX;
        if (Math.abs(dx) > 6) {
          hasDragged = true;
          stage.classList.add('is-dragging');
        }
        if (hasDragged) {
          currentPos = dragStartPos - dx / Math.max(150, metrics.step1);
          render();
        }
      });

      window.addEventListener('mouseup', function () {
        if (!isDragging || dragMode !== 'mouse') return;
        var dx = dragLastX - dragStartX;
        var dragged = hasDragged;
        isDragging = false;
        dragMode = null;
        stage.classList.remove('is-dragging');

        if (dragged) {
          suppressNextClick = true;
          var snapTarget = Math.round(currentPos);
          if (Math.abs(dx) > 45 && snapTarget === Math.round(dragStartPos)) {
            snapTarget = Math.round(dragStartPos) + (dx < 0 ? 1 : -1);
          }
          animateTo(snapTarget);
          resetAutoplay();
          setTimeout(function () { suppressNextClick = false; }, 120);
        }
      });

      // Visibility & reduced-motion listeners
      if ('IntersectionObserver' in window) {
        var observer = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            isInViewport = entry.isIntersecting;
            syncVideos();
          });
        }, { threshold: 0.1 });
        observer.observe(carousel);
      }

      document.addEventListener('visibilitychange', function () {
        syncVideos();
      });

      if (reducedMotionQuery && typeof reducedMotionQuery.addEventListener === 'function') {
        reducedMotionQuery.addEventListener('change', function (e) {
          prefersReducedMotion = e.matches;
          if (prefersReducedMotion) {
            stopAutoplay();
          } else {
            startAutoplay();
          }
        });
      }

      var resizeTimer = null;
      window.addEventListener('resize', function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
          measure();
          render();
        }, 60);
      });

      // Initial layout & start
      measure();
      render();
      syncVideos();
      startAutoplay();
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initInstagramReelsCarousel);
    } else {
      initInstagramReelsCarousel();
    }
  })();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = instagramPosts;
}
