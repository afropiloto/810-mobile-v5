import {ImageResponse} from 'next/og';

export async function GET(
  _req: Request,
  ctx: {params: Promise<{size: string}>}
) {
  const {size} = await ctx.params;
  const px = size === '192' ? 192 : size === '180' ? 180 : 512;
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#09090b',
          color: '#CCFF00',
          fontSize: px * 0.46,
          fontWeight: 800,
          letterSpacing: -px * 0.02,
        }}
      >
        810
      </div>
    ),
    {width: px, height: px}
  );
}
