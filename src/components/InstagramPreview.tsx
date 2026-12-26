import { useEffect, useState } from 'react';
import { useEditorial } from '../editorial';

type InstagramPreviewProps = {
  caption: string;
  format: string;
  hashtags: string;
  imageUrls: string[];
  title: string;
  username?: string;
  videoUrl: string;
};

export function InstagramPreview({
  caption,
  format,
  hashtags,
  imageUrls,
  title,
  username,
  videoUrl,
}: InstagramPreviewProps) {
  const { profile } = useEditorial();
  const handle = username || profile.handle;
  const [slide, setSlide] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [liked, setLiked] = useState(false);

  const images = imageUrls.filter(Boolean);
  const isReel = format === 'Reel';
  const total = images.length;

  useEffect(() => { setSlide(0); }, [images.join('|')]);

  const fullCaption = [caption.trim(), hashtags.trim()].filter(Boolean).join('\n\n');
  const longCaption = fullCaption.length > 180;
  const visibleCaption = expanded || !longCaption ? fullCaption : `${fullCaption.slice(0, 180).trimEnd()}…`;

  return (
    <div className="phone-preview" aria-label="Preview do post no celular">
      <div className="phone-notch" aria-hidden="true" />
      <div className="phone-screen">
        <div className="ig-header">
          <span className="ig-avatar">{profile.initials}</span>
          <div className="ig-identity">
            <strong>{handle}</strong>
            <small>{profile.brandName} · {profile.country}</small>
          </div>
          <span className="ig-more" aria-hidden="true">•••</span>
        </div>

        <div className="ig-media">
          {isReel && videoUrl.trim() ? (
            <video controls playsInline poster={images[0] || undefined} src={videoUrl.trim()} />
          ) : total > 0 ? (
            <>
              <img alt={title || 'Arte do post'} referrerPolicy="no-referrer" src={images[Math.min(slide, total - 1)]} />
              {total > 1 ? (
                <>
                  <span className="ig-carousel-count">{slide + 1}/{total}</span>
                  {slide > 0 ? (
                    <button className="ig-nav prev" aria-label="Slide anterior" onClick={() => setSlide((i) => i - 1)} type="button">‹</button>
                  ) : null}
                  {slide < total - 1 ? (
                    <button className="ig-nav next" aria-label="Próximo slide" onClick={() => setSlide((i) => i + 1)} type="button">›</button>
                  ) : null}
                  <div className="ig-dots" aria-hidden="true">
                    {images.map((_, index) => <span className={index === slide ? 'active' : ''} key={index} />)}
                  </div>
                </>
              ) : null}
            </>
          ) : (
            <div className="ig-empty-media">
              <span>{isReel ? '▷' : '✦'}</span>
              <strong>{isReel ? 'Vídeo do Reel pendente' : 'Arte do post pendente'}</strong>
              <small>{isReel ? 'Envie o MP4 na aba Arte' : 'Envie uma imagem ou monte o carrossel'}</small>
            </div>
          )}
          {isReel ? <span className="ig-reel-badge">REEL</span> : null}
        </div>

        <div className="ig-body">
          <div className="ig-actions">
            <button
              aria-label={liked ? 'Descurtir' : 'Curtir'}
              className={liked ? 'liked' : ''}
              onClick={() => setLiked((v) => !v)}
              type="button"
            >{liked ? '♥' : '♡'}</button>
            <span aria-hidden="true">◯</span>
            <span aria-hidden="true">➤</span>
            <span aria-hidden="true" className="ig-save">▢</span>
          </div>

          <div className="ig-caption">
            <strong>{handle}</strong>{' '}
            {visibleCaption || <span className="ig-caption-placeholder">Sua legenda aparece aqui…</span>}
            {longCaption ? (
              <button className="ig-more-text" onClick={() => setExpanded((v) => !v)} type="button">
                {expanded ? ' menos' : ' mais'}
              </button>
            ) : null}
          </div>
          <p className="ig-time">agora · visualização do feed</p>
        </div>
      </div>
    </div>
  );
}
