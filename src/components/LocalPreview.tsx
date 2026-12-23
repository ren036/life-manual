import { Image } from '@mantine/core';
import { useState, useEffect } from 'react';
export function LocalPreview({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const value = URL.createObjectURL(file);
    setUrl(value);
    return () => URL.revokeObjectURL(value);
  }, [file]);
  return <Image src={url || undefined} alt={file.name} w="100%" h="100%" fit="cover" />;
}
