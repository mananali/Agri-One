import { Image as ExpoImage, type ImageProps } from "expo-image";
import { memo } from "react";
import type { ImageSourcePropType } from "react-native";

type CachedImageProps = Omit<ImageProps, "source" | "contentFit"> & {
  source?: ImageSourcePropType;
  contentFit?: ImageProps["contentFit"];
  resizeMode?: ImageProps["contentFit"];
};

export const CachedImage = memo(function CachedImage({ source, contentFit, resizeMode, cachePolicy, ...props }: CachedImageProps) {
  const normalizedSource = source == null ? undefined : Array.isArray(source) ? [...source] as ImageProps["source"] : source as ImageProps["source"];
  return <ExpoImage {...props} source={normalizedSource} contentFit={contentFit ?? resizeMode ?? "cover"} cachePolicy={cachePolicy ?? "memory-disk"} />;
});
